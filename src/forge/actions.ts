// Rovo agent actions, also exposed as MCP tools by the rovo:mcp module (except save-state-of-play).
// Handler signature per the action module docs: (payload, context). Inputs are on payload;
// the caller's accountId is on context.accountId. Inputs are never used for authorization.
// Outputs are compact plain text for the agent's context: trimmed facts, no raw REST JSON.
import type { Handover, LedgerEntry, Recap, RecapLine, WorkItem } from '../core/types';
import type { JiraIssue } from '../core/raw';
import { adfToText, excerpt } from '../core/adf';
import { coverStateOfPlay, firstName, formatDate, formatRange } from '../core/render';
import { mentionTexts, ownerNameVariants, viewComment } from '../core/demo';
import { describeEntry } from '../core/recap';
import { isWaitingOnOwner } from '../core/signals';
import { isAuthError, todayUTC } from './http';
import * as jira from './jira';
import { JQL } from './gather';
import {
  applyRovoLines,
  callerFrom,
  checkIssueKey,
  computeRecap,
  defaultDeps,
  issueBriefFor,
  ledgerFor,
  loadOwned,
  siteUrlFor,
  type Caller,
  type Deps,
} from './service';

export const CONSENT_MESSAGE = 'Baton needs your permission first. Open Baton once in Jira or ask Baton in Rovo chat, then try again.';
const MAX_OUTPUT = 20_000;

type ActionFn = (payload: Record<string, unknown>, caller: Caller, deps: Deps) => Promise<string>;

let depsOverride: Deps | undefined;
/** Tests inject an in-memory repo and a fixed clock. */
export function setActionDeps(d: Deps | undefined): void {
  depsOverride = d;
}

function action(what: string, fn: ActionFn) {
  return async (payload: unknown, context?: unknown): Promise<string> => {
    try {
      const caller = callerFrom(context);
      const out = await fn((payload ?? {}) as Record<string, unknown>, caller, depsOverride ?? defaultDeps());
      return out.length > MAX_OUTPUT ? out.slice(0, MAX_OUTPUT) + '\n(cut short)' : out;
    } catch (e) {
      if (isAuthError(e)) return CONSENT_MESSAGE;
      return `Baton could not ${what}: ${e instanceof Error ? e.message : String(e)}`;
    }
  };
}

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const short = (s: string | undefined, max = 160): string => (s ? excerpt(s, max) : '');

/** Caller's handover: explicit id (must be theirs), else draft, else active, else latest. */
async function ownHandover(deps: Deps, caller: Caller, id: string | undefined, prefer: ('draft' | 'active' | 'returned')[]): Promise<Handover | undefined> {
  if (id) return loadOwned(deps, id, caller);
  const idx = await deps.repo.getOwnerIndex(caller.accountId);
  for (const kind of prefer) {
    const hid = kind === 'draft' ? idx.draftId : kind === 'active' ? idx.activeId : idx.history?.[idx.history.length - 1];
    if (!hid) continue;
    const h = await deps.repo.getHandover(hid);
    if (h && h.status === kind) return h;
  }
  return undefined;
}

function period(h: Handover, today: string): string {
  const reason = h.reason === 'leave' ? 'leave' : h.reason === 'role_change' ? 'role change' : 'leaving';
  return `${reason}, ${formatRange(h.start, h.end, today)}`;
}

function itemBlock(item: WorkItem, n: number, today: string): string {
  const f = item.facts;
  const facts: string[] = [];
  if (f.status) facts.push(`status ${f.status}`);
  if (f.priority) facts.push(`priority ${f.priority}`);
  if (f.dueDate) facts.push(`due ${formatDate(f.dueDate, today)}`);
  if (f.assignee) facts.push(`assignee ${f.assignee.displayName}`);
  if (f.lastActivity) facts.push(`last activity: ${f.lastActivity.by.displayName} ${f.lastActivity.what} on ${formatDate(f.lastActivity.at, today)}`);
  if (f.lastQuestion) facts.push(`question from ${f.lastQuestion.by.displayName} on ${formatDate(f.lastQuestion.at, today)}: "${short(f.lastQuestion.excerpt, 200)}"`);
  if (f.blocks?.length) facts.push(`blocks ${f.blocks.map((b) => b.key).join(', ')}`);
  if (f.blockedBy?.length) facts.push(`blocked by ${f.blockedBy.map((b) => b.key).join(', ')}`);
  if (f.openComments) facts.push(`${f.openComments} open comments`);
  if (f.lastEditedBy && f.lastEditedAt) facts.push(`last edited by ${f.lastEditedBy.displayName} on ${formatDate(f.lastEditedAt, today)}`);
  if (f.openTasks?.length) facts.push(`open tasks: ${f.openTasks.map((t) => short(t.text, 60)).join('; ')}`);
  const comments = (f.recentComments ?? []).slice(0, 3).map((c) => `${c.by.displayName} (${formatDate(c.at, today)}): "${short(c.excerpt, 140)}"`);
  const s = item.stateOfPlay;
  const lines = [
    `${n}. ${item.key ? item.key + ' ' : ''}${short(item.title, 120)} | ${item.kind} | risk ${item.risk.level} (${item.risk.score})`,
    `   ID to copy exactly into save-state-of-play: ${item.id}`,
    `   Signals: ${item.signals.map((x) => x.reason).join('; ') || 'none'}`,
    `   Facts: ${facts.join('; ') || 'none'}`,
  ];
  if (comments.length) lines.push(`   Recent comments: ${comments.join(' | ')}`);
  lines.push(
    `   Cover: ${item.cover ? item.cover.displayName : 'none chosen'}${item.candidates[0]?.reasons.length ? ' (' + item.candidates[0].reasons.join(', ') + ')' : ''}; mode ${item.mode}${item.include ? '' : '; NOT included'}`,
  );
  lines.push(`   Current lines (${s.source}): stands: ${s.stands} | waiting on: ${s.waitingOn} | next: ${s.next}`);
  return lines.join('\n');
}

function ledgerLine(e: LedgerEntry, today: string): string {
  const quote = e.excerpt ? `: "${short(e.excerpt, 140)}"` : '';
  return `${e.issueKey}: ${describeEntry(e, today)}${e.type === 'commented' ? quote : ''}${e.mentionsOwner ? ' (mentions the owner)' : ''}`;
}

function recapText(r: Recap, today: string): string {
  const section = (title: string, lines: RecapLine[]): string[] =>
    lines.length ? [`${title}:`, ...lines.slice(0, 15).map((l) => `- ${l.key ? l.key + ' ' : ''}${short(l.title, 90)}: ${l.text}${l.quote ? ` Quote: "${short(l.quote, 200)}"` : ''}`)] : [];
  return [
    `Recap for ${r.owner.displayName}, handover ${r.handoverId} (${formatRange(r.period.start, r.period.end, today)}).`,
    r.headline,
    ...section('Waiting on you', r.waitingOnYou),
    ...section('Came back to you', r.cameBack),
    ...section('Decided', r.decided),
    ...section('Closed', r.closed),
    ...section('Still with the cover', r.stillWithCover),
    ...section('Quiet', r.quiet),
  ].join('\n');
}

// ------------------------------------------------------------------ actions

export const getHandoverDraft = action('read the handover draft', async (payload, caller, deps) => {
  const h = await ownHandover(deps, caller, str(payload.handoverId), ['draft', 'active']);
  if (!h) return 'You have no handover draft. Open Baton in Jira (Apps > Baton) and press "Gather my work" first.';
  const today = todayUTC(deps.clock());
  const items = h.items.filter((i) => i.include).slice(0, 60);
  const head = [
    `Handover ${h.id} (${h.status}) for ${h.owner.displayName}: ${period(h, today)}.`,
    h.defaultCover ? `Default cover: ${h.defaultCover.displayName}.` : 'No default cover chosen.',
    h.note ? `Owner's note: ${short(h.note, 300)}` : '',
    `Items (${items.length}, highest risk first). Each item has an "ID to copy exactly" line. When you call save-state-of-play, put that id, character for character, in "id" (for example "${items[0]?.id ?? 'issue:PROJ-1'}"). Do not add, drop or change a prefix: a Confluence page id looks like "page:123", never "issue:page:123".`,
  ].filter(Boolean);
  return [...head, ...items.map((it, i) => itemBlock(it, i + 1, today))].join('\n');
});

export const saveStateOfPlay = action('save the state of play', async (payload, caller, deps) => {
  const id = str(payload.handoverId);
  if (!id) return 'Missing handoverId. Call get-handover-draft first and use the id it gives.';
  const h = await loadOwned(deps, id, caller);
  if (h.status !== 'draft') return 'This handover has been passed already, so its lines are locked.';
  const raw = String(payload.items ?? '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return 'The items input must be a JSON array like [{"id":"issue:PROJ-1","stands":"...","waitingOn":"...","next":"..."}].';
  }
  const list = Array.isArray(parsed) ? parsed : (parsed as { items?: unknown })?.items;
  if (!Array.isArray(list)) return 'The items input must be a JSON array.';
  const lines = list.slice(0, 200).map((x) => {
    const o = (x ?? {}) as Record<string, unknown>;
    return { id: String(o.id ?? ''), stands: String(o.stands ?? ''), waitingOn: String(o.waitingOn ?? ''), next: String(o.next ?? ''), riskNote: o.riskNote ? String(o.riskNote) : undefined };
  });
  const { handover, saved, skipped, unknown, edited } = applyRovoLines(h, lines, deps.clock().toISOString());
  await deps.repo.saveHandover(handover);
  const notes: string[] = [];
  if (unknown.length) {
    const valid = h.items.filter((i) => i.include).slice(0, 60).map((i) => i.id).join(', ');
    notes.push(`Not saved, id not in this handover: ${unknown.slice(0, 10).map((x) => `"${x}"`).join(', ')}. Use an id exactly as get-handover-draft shows it. Valid ids: ${valid}.`);
  }
  if (edited.length) notes.push(`Not saved, already edited by the owner: ${edited.slice(0, 10).join(', ')}.`);
  const missing = skipped.length - unknown.length - edited.length;
  if (missing > 0) notes.push(`Not saved, a line (stands, waitingOn or next) was empty: ${missing} item${missing === 1 ? '' : 's'}.`);
  return `Saved the state of play for ${saved} item${saved === 1 ? '' : 's'} in handover ${h.id}.${notes.length ? ' ' + notes.join(' ') : ''} The owner can review and edit them in Baton before passing the baton.`;
});

export const getHandoverSummary = action('read your handovers', async (_payload, caller, deps) => {
  const today = todayUTC(deps.clock());
  const idx = await deps.repo.getOwnerIndex(caller.accountId);
  const out: string[] = [];
  for (const [label, hid] of [
    ['Draft', idx.draftId],
    ['Active', idx.activeId],
  ] as const) {
    if (!hid) continue;
    const h = await deps.repo.getHandover(hid);
    if (!h) continue;
    const inc = h.items.filter((i) => i.include);
    const high = inc.filter((i) => i.risk.level === 'high').length;
    const covers = [...new Set(inc.map((i) => i.cover?.displayName).filter(Boolean))];
    out.push(
      `${label} handover ${h.id}: ${period(h, today)}. ${inc.length} items (${high} high risk). Covers: ${covers.join(', ') || 'none chosen'}.${h.page ? ` Page: ${h.page.url}` : ''}`,
    );
  }
  const covering = (await deps.repo.listCovering(caller.accountId)).filter((h) => h.status === 'active');
  for (const h of covering) {
    const mine = h.items.filter((i) => i.include && i.cover?.accountId === caller.accountId);
    out.push(
      `You are covering ${mine.length} thing${mine.length === 1 ? '' : 's'} for ${h.owner.displayName} (${period(h, today)}), handover ${h.id}: ${mine
        .slice(0, 15)
        .map((i) => i.key ?? short(i.title, 50))
        .join(', ')}.`,
    );
  }
  return out.length ? out.join('\n') : 'You have no handover and are not covering anyone. Open Baton in Jira to start one.';
});

export const whatsWaitingOnMe = action('check what is waiting on you', async (_payload, caller, deps) => {
  const today = todayUTC(deps.clock());
  const settle = <T>(p: Promise<T>, fb: T) =>
    p.catch((e) => {
      if (isAuthError(e)) throw e;
      return fb;
    });
  const [assigned, watching, approvals] = await Promise.all([
    settle(jira.searchJql('user', JQL.assigned, { max: 50 }), [] as JiraIssue[]),
    settle(jira.searchJql('user', JQL.waiting, { max: 50, changelog: false }), [] as JiraIssue[]),
    settle(jira.searchJql('user', JQL.approvals, { max: 25, changelog: false }), [] as JiraIssue[]),
  ]);
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const issue of [...assigned, ...watching]) {
    if (seen.has(issue.key)) continue;
    seen.add(issue.key);
    const w = isWaitingOnOwner(issue, caller.accountId);
    if (!w.waiting) continue;
    const q = w.question;
    lines.push(`- ${issue.key} ${short(issue.fields.summary, 90)}: ${q ? `${q.by.displayName} asked on ${formatDate(q.at, today)}: "${short(q.excerpt, 160)}"` : 'someone is waiting on your answer'}`);
  }
  for (const a of approvals) lines.push(`- ${a.key} ${short(a.fields.summary, 90)}: your approval is pending`);
  return lines.length ? [`Waiting on you (${lines.length}):`, ...lines.slice(0, 40)].join('\n') : 'Nothing is waiting on you right now.';
});

export const changesSince = action('list the changes', async (payload, caller, deps) => {
  const today = todayUTC(deps.clock());
  const sinceIn = str(payload.since);
  if (sinceIn && Number.isNaN(Date.parse(sinceIn))) return 'The since input must be a date like 2026-12-23.';
  const own = await ownHandover(deps, caller, undefined, ['active', 'returned']);
  const covering = (await deps.repo.listCovering(caller.accountId)).filter((h) => h.status === 'active' && h.id !== own?.id);
  const handovers = [...(own ? [own] : []), ...covering];
  if (!handovers.length) return 'You have no passed handover and are not covering anyone, so there is nothing to report.';
  const out: string[] = [];
  for (const h of handovers) {
    const since = sinceIn ?? h.passedAt ?? h.start;
    const sinceMs = Date.parse(since);
    const entries = (await ledgerFor(deps, h, caller)).filter((e) => Date.parse(e.at) >= sinceMs).sort((a, b) => a.at.localeCompare(b.at));
    const whose = h.owner.accountId === caller.accountId ? 'your handover' : `${h.owner.displayName}'s handover (you cover it)`;
    out.push(`Since ${formatDate(since.slice(0, 10), today)} on ${whose} ${h.id}: ${entries.length ? entries.length + ' changes' : 'no changes recorded'}.`);
    out.push(...entries.slice(-40).map((e) => '- ' + ledgerLine(e, today)));
  }
  return out.join('\n');
});

export const getIssueBrief = action('read the issue brief', async (payload, caller, deps) => {
  const key = checkIssueKey(payload.issueKey);
  const today = todayUTC(deps.clock());
  const brief = await issueBriefFor(deps, key, caller);
  const live = await jira.getIssues('user', [key], { fields: ['summary', 'status', 'assignee', 'comment', 'duedate', 'priority'], changelog: false }).catch((e) => {
    if (isAuthError(e)) throw e;
    return [] as JiraIssue[];
  });
  const issue = live[0];
  const lines: string[] = [];
  if (!brief) {
    if (!issue) return `Baton has no handover for ${key}, and you cannot see that issue.`;
    lines.push(`Baton has no handover for ${key}.`);
  } else {
    const h = brief.handover;
    const it = brief.item;
    // The saved lines speak to the owner ("while you are away"); everyone else reads them about the owner.
    const s = brief.viewer === 'owner' ? it.stateOfPlay : { ...it.stateOfPlay, ...coverStateOfPlay(it, h, today) };
    const ownerFirst = firstName(h.owner);
    lines.push(
      brief.viewer === 'owner'
        ? `Viewer: the owner, ${h.owner.displayName}. Address them as "you".`
        : `Viewer: ${brief.viewer === 'cover' ? 'a cover' : 'someone else'}, NOT the owner. Refer to the owner by name (${ownerFirst}), never as "you".`,
      `${key} ${short(it.title, 120)} was handed over by ${h.owner.displayName}${it.cover ? ` to ${it.cover.displayName}` : ''} (${it.mode}), ${formatRange(h.start, h.end, today)}; handover ${h.id} is ${h.status}.`,
      `State of play when handed over: stands: ${s.stands} | waiting on: ${s.waitingOn} | next: ${s.next}${s.riskNote ? ` | risk: ${s.riskNote}` : ''}`,
      `Risk then: ${it.risk.level}. Signals: ${it.signals.map((x) => x.reason).join('; ') || 'none'}.`,
    );
    if (h.page) lines.push(`Handover page: ${h.page.url}`);
    lines.push(brief.ledger.length ? 'Since the handover:' : 'Since the handover: nothing recorded yet.');
    lines.push(...brief.ledger.slice(-20).map((e) => '- ' + ledgerLine(e, today)));
  }
  if (issue) {
    const f = issue.fields;
    lines.push(`Now: status ${f.status?.name ?? 'unknown'}; assignee ${f.assignee?.displayName ?? 'nobody'}${f.duedate ? `; due ${formatDate(f.duedate, today)}` : ''}${f.priority ? `; priority ${f.priority.name}` : ''}.`);
    const comments = [...(f.comment?.comments ?? [])].sort((a, b) => b.created.localeCompare(a.created)).slice(0, 5);
    if (comments.length) {
      lines.push('Last comments (newest first):');
      const ownerNames = brief ? ownerNameVariants(brief.handover.owner) : [];
      lines.push(
        ...comments.map((c) => {
          const v = viewComment(c.author, adfToText(c.body), [...ownerNames, ...(brief ? mentionTexts(c.body, brief.handover.owner.accountId) : [])]);
          return `- ${v.name || 'Someone'} on ${formatDate(c.created, today)}: "${short(v.text, 240)}"`;
        }),
      );
    }
  }
  return lines.join('\n');
});

export const getRecap = action('build the recap', async (payload, caller, deps) => {
  const h = await ownHandover(deps, caller, str(payload.handoverId), ['active', 'returned']);
  if (!h) return 'You have no passed handover yet, so there is nothing to catch up on.';
  const recap = await computeRecap(deps, h, await siteUrlFor(caller));
  return recapText(recap, todayUTC(deps.clock())) + `\nOwner first name: ${firstName(h.owner)}.`;
});
