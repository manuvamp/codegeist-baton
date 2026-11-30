// "While you were out": the recap the owner reads when they are back. Pure.
import { adfMentions, adfToText, excerpt } from './adf';
import { findDecision } from './decision';
import { isDemoPerson } from './demo';
import { dedupeEntries, historyToEntries, preferDemoActors, readComment, tidyEntries, userToPerson } from './ledger';
import type { JiraIssue } from './raw';
import { firstName, formatDate, formatRange } from './render';
import { assignSucceeded } from './takeback';
import type { Handover, ISODate, LedgerEntry, Person, Recap, RecapLine, WorkItem } from './types';

export interface RecapInput {
  handover: Handover;
  ledger: LedgerEntry[];
  current: JiraIssue[];
  newlyAssigned: JiraIssue[];
  mentionedUnanswered: JiraIssue[];
  approvals: JiraIssue[];
  today: ISODate;
  now: ISODate;
  siteUrl: string;
}

const ts = (iso?: string): number => (iso ? Date.parse(iso) : NaN);
/** A first name; a demo actor keeps its whole name so the line ends with "(demo)": "Ryan Lee (demo) closed it". */
const name = (p?: Person): string => (isDemoPerson(p) && p?.displayName ? p.displayName : firstName(p));
const isDone = (i?: JiraIssue): boolean => i?.fields.status?.statusCategory?.key === 'done';
const issueUrl = (siteUrl: string, key: string): string => `${siteUrl.replace(/\/+$/, '')}/browse/${key}`;

/** "Can we ...?" with the leading "@Manu" mentions removed. */
function questionText(raw: string, owner: Person): string {
  let s = raw.trim();
  const names = [owner.displayName, firstName(owner)].filter(Boolean).sort((a, b) => b.length - a.length);
  let changed = true;
  while (changed) {
    changed = false;
    for (const n of names) {
      const at = '@' + n;
      if (s.toLowerCase().startsWith(at.toLowerCase())) {
        s = s.slice(at.length).replace(/^[\s,:;.\-–]+/, '');
        changed = true;
      }
    }
  }
  s = excerpt(s, 140);
  return s.charAt(0).toUpperCase() + s.slice(1);
}

const quoted = (prefix: string, q: string): string => `${prefix}: "${q}"${/[.?!…]$/.test(q) ? '' : '.'}`;

function askedLine(by: Person | undefined, at: string, text: string, owner: Person, today: ISODate): string {
  const q = questionText(text, owner);
  const verb = q.includes('?') ? 'asked you' : 'mentioned you';
  return q ? quoted(`${name(by)} ${verb} on ${formatDate(at, today)}`, q) : `${name(by)} mentioned you on ${formatDate(at, today)}.`;
}

/** One clause about a ledger entry: "Priya moved it to In Review on Dec 30". */
export function describeEntry(e: LedgerEntry, today: ISODate): string {
  const who = name(e.actor);
  const on = `on ${formatDate(e.at, today)}`;
  switch (e.type) {
    case 'status_changed':
      return e.to ? `${who} moved it to ${e.to} ${on}` : `${who} changed its status ${on}`;
    case 'commented':
      return `${who} commented ${on}`;
    case 'assignee_changed':
      if (e.toId && e.toId === e.actor?.accountId) return `${who} took it over ${on}`;
      return e.to ? `${who} reassigned it to ${firstName({ accountId: '', displayName: e.to })} ${on}` : `${who} unassigned it ${on}`;
    case 'resolved':
      return `${who} closed it ${on}`;
    case 'reopened':
      return `${who} reopened it ${on}`;
    case 'due_changed':
      return e.to ? `${who} moved the due date to ${formatDate(e.to, today)} ${on}` : `${who} removed the due date ${on}`;
    case 'priority_changed':
      return e.to ? `${who} changed the priority to ${e.to} ${on}` : `${who} changed the priority ${on}`;
    case 'mentioned_owner':
      return `${who} mentioned you ${on}`;
  }
}

/** Latest comment mentioning the owner, by someone else, with no owner comment after it. */
function unansweredMention(comments: LedgerEntry[], ownerId: string): LedgerEntry | undefined {
  let pending: LedgerEntry | undefined;
  for (const c of comments) {
    if (c.actor?.accountId === ownerId) pending = undefined;
    else if (c.mentionsOwner) pending = c;
  }
  return pending;
}

/** Same check on a raw issue's comments (for issues outside the handover). */
function unansweredOnIssue(issue: JiraIssue, owner: Person, sinceMs: number): { by?: Person; at: string; text: string } | undefined {
  const ownerId = owner.accountId;
  const comments = [...(issue.fields.comment?.comments ?? [])].sort((a, b) => ts(a.created) - ts(b.created));
  let pending: { by?: Person; at: string; text: string } | undefined;
  for (const c of comments) {
    if (c.author?.accountId === ownerId) pending = undefined;
    else if (adfMentions(c.body).includes(ownerId) && ts(c.created) > sinceMs) {
      const read = c.author?.accountType === 'app' ? readComment(userToPerson(c.author), adfToText(c.body), owner, c.body) : undefined;
      pending = { by: read ? read.actor : userToPerson(c.author), at: c.created, text: read ? read.text : adfToText(c.body) };
    }
  }
  return pending;
}

interface Ranked { line: RecapLine; rank: number }

const sortLines = (xs: Ranked[]): RecapLine[] =>
  xs.sort((a, b) => a.rank - b.rank || (ts(a.line.at) || 0) - (ts(b.line.at) || 0)).map((x) => x.line);

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

const PASS_ECHO_MS = 15 * 60 * 1000;

/**
 * The owner's own pass shows up in the issue history (assignment to the cover, the handover comment).
 * It is not news, so the recap leaves it out. Other changes by the owner right after the pass (closing
 * an issue, taking one back) stay.
 */
export function isPassEcho(e: LedgerEntry, h: Handover, passedMs: number): boolean {
  if (e.actor?.accountId !== h.owner.accountId) return false;
  const t = ts(e.at);
  if (t < passedMs - 60_000 || t > passedMs + PASS_ECHO_MS) return false;
  if (e.type === 'commented') return /^Handed over by Baton\b/.test(e.excerpt ?? '');
  if (e.type === 'assignee_changed') {
    const item = h.items.find((i) => i.kind === 'issue' && i.key === e.issueKey);
    return !!item?.cover && !!e.toId && e.toId === item.cover.accountId;
  }
  return false;
}

export function buildRecap(input: RecapInput): Recap {
  const { handover: h, today, siteUrl } = input;
  const owner = h.owner;
  const ownerId = owner.accountId;
  const passedAt = h.passedAt ?? `${h.start}T00:00:00.000Z`;
  const sinceMs = ts(passedAt);
  // Back early (even before the leave started, as in a demo): the period runs from the pass to today.
  const passDay = passedAt.slice(0, 10);
  const start = today < h.start && passDay < h.start ? passDay : h.start;
  const end0 = h.end && h.end <= today ? h.end : today;
  const end = end0 < start ? start : end0;
  const period = { start, end };

  const currentByKey = new Map(input.current.map((i) => [i.key, i]));
  const hForHistory: Handover = { ...h, passedAt };
  const entriesByKey = new Map<string, LedgerEntry[]>();
  const own = input.ledger.filter((e) => e.handoverId === h.id || !e.handoverId);
  // Jira's history names the owner for the demo simulation's closes and hand-backs (it ran as the owner):
  // where the ledger recorded the demo cover for the same change, that cover is the actor.
  const fromHistory = preferDemoActors(input.current.flatMap((i) => historyToEntries(i, hForHistory)), own, ownerId);
  const all = dedupeEntries(tidyEntries([...own, ...fromHistory], owner))
    .filter((e) => ts(e.at) >= sinceMs)
    .filter((e) => !isPassEcho(e, h, sinceMs));
  for (const e of all) {
    const xs = entriesByKey.get(e.issueKey) ?? [];
    xs.push(e);
    entriesByKey.set(e.issueKey, xs);
  }

  const waiting: Ranked[] = [];
  const cameBack: Ranked[] = [];
  const decided: Ranked[] = [];
  const closed: Ranked[] = [];
  const still: Ranked[] = [];
  const quiet: Ranked[] = [];
  const seenKeys = new Set<string>();

  const items = h.items.filter((i) => i.kind === 'issue' && i.include && i.key);
  for (const item of items) {
    const key = item.key as string;
    seenKeys.add(key);
    const cur = currentByKey.get(key);
    const entries = entriesByKey.get(key) ?? [];
    const lineBase = (): RecapLine => ({ itemId: item.id, key, title: cur?.fields.summary ?? item.title, url: item.url, text: '' });
    const rank = -item.risk.score;

    // Decided: every comment with decision language (an item can also sit in another section).
    for (const c of entries.filter((e) => e.type === 'commented' && e.excerpt)) {
      const quote = findDecision(c.excerpt as string);
      if (!quote) continue;
      decided.push({
        rank,
        line: { ...lineBase(), text: quoted(`${name(c.actor)} wrote on ${formatDate(c.at, today)}`, quote), actor: c.actor, at: c.at, quote },
      });
    }

    // Closed.
    const resolution = [...entries].reverse().find((e) => e.type === 'resolved' || e.type === 'reopened');
    const closedNow = cur ? isDone(cur) : resolution?.type === 'resolved';
    if (closedNow) {
      const r = resolution?.type === 'resolved' ? resolution : undefined;
      const at = r?.at ?? cur?.fields.resolutiondate ?? cur?.fields.updated;
      const text = r?.actor?.displayName
        ? `${name(r.actor)} closed it on ${formatDate(r.at, today)}.`
        : at
          ? `It was closed on ${formatDate(at, today)}.`
          : 'It was closed while you were out.';
      closed.push({ rank, line: { ...lineBase(), text, actor: r?.actor, at } });
      continue;
    }

    // Who had it at pass time, and who has it now.
    const atPassId = item.mode === 'assign' && assignSucceeded(h, item) ? item.cover?.accountId : item.facts.assignee?.accountId;
    const lastAssign = [...entries].reverse().find((e) => e.type === 'assignee_changed');
    const nowId = cur ? (cur.fields.assignee?.accountId ?? undefined) : lastAssign ? lastAssign.toId : atPassId;
    const nowPerson: Person | undefined = cur
      ? userToPerson(cur.fields.assignee)
      : lastAssign
        ? lastAssign.toId
          ? { accountId: lastAssign.toId, displayName: lastAssign.to ?? '' }
          : undefined
        : nowId === item.cover?.accountId
          ? item.cover
          : item.facts.assignee ?? undefined;
    const isBack = nowId === ownerId && atPassId !== ownerId;
    const backEntry = [...entries].reverse().find((e) => e.type === 'assignee_changed' && e.toId === ownerId);

    // Waiting on you: someone mentioned the owner and the owner has not replied.
    const ask = unansweredMention(entries.filter((e) => e.type === 'commented'), ownerId);
    if (ask) {
      let text = askedLine(ask.actor, ask.at, ask.excerpt ?? '', owner, today);
      if (isBack) text += ' It is assigned to you again.';
      waiting.push({ rank: 0, line: { ...lineBase(), text, actor: ask.actor, at: ask.at } });
      continue;
    }

    if (isBack) {
      const text = backEntry?.actor?.displayName
        ? backEntry.actor.accountId === ownerId
          ? `You took it back on ${formatDate(backEntry.at, today)}.`
          : `${name(backEntry.actor)} assigned it back to you on ${formatDate(backEntry.at, today)}.`
        : 'It was assigned back to you.';
      cameBack.push({ rank, line: { ...lineBase(), text, actor: backEntry?.actor, at: backEntry?.at } });
      continue;
    }

    if (entries.length === 0) {
      const holder = nowPerson && nowPerson.accountId !== ownerId ? `; ${name(nowPerson)} still has it` : '';
      quiet.push({
        rank,
        line: { ...lineBase(), text: `Nothing has happened since you handed it over on ${formatDate(passedAt, today)}${holder}.`, actor: nowPerson },
      });
      continue;
    }

    // Still moving, with the cover (or with whoever has it now).
    const latest = entries[entries.length - 1];
    let text = describeEntry(latest, today);
    const latestNamesHolder = latest.type === 'assignee_changed' && (latest.toId ?? null) === (nowPerson?.accountId ?? null);
    if (latestNamesHolder) {
      // "Lee reassigned it to Sam" already says who has it.
    } else if (nowPerson && nowPerson.accountId !== latest.actor?.accountId && nowPerson.accountId !== ownerId) {
      text += `, and ${name(nowPerson)} has it now`;
    } else if (!nowPerson) {
      text += ', and nobody is assigned now';
    }
    still.push({ rank, line: { ...lineBase(), text: text + '.', actor: latest.actor, at: latest.at } });
  }

  // Waiting on you, outside the handover: mentions, new assignments, approvals.
  const extraWaiting = new Map<string, Ranked>();
  for (const issue of input.mentionedUnanswered) {
    if (seenKeys.has(issue.key) || isDone(issue)) continue;
    const ask = unansweredOnIssue(issue, owner, sinceMs);
    if (!ask) continue;
    extraWaiting.set(issue.key, {
      rank: 1,
      line: { key: issue.key, title: issue.fields.summary, url: issueUrl(siteUrl, issue.key), text: askedLine(ask.by, ask.at, ask.text, owner, today), actor: ask.by, at: ask.at },
    });
  }
  for (const issue of input.newlyAssigned) {
    if (seenKeys.has(issue.key) || extraWaiting.has(issue.key) || isDone(issue)) continue;
    const hist = [...(issue.changelog?.histories ?? [])]
      .filter((x) => ts(x.created) >= sinceMs && x.items.some((i) => (i.fieldId ?? i.field) === 'assignee' && i.to === ownerId))
      .sort((a, b) => ts(b.created) - ts(a.created))[0];
    const by = userToPerson(hist?.author);
    const at = hist?.created ?? issue.fields.created;
    const text =
      by && by.accountId !== ownerId && at
        ? `${name(by)} assigned it to you on ${formatDate(at, today)}.`
        : at
          ? `It was assigned to you on ${formatDate(at, today)}.`
          : 'It was assigned to you while you were out.';
    extraWaiting.set(issue.key, { rank: 3, line: { key: issue.key, title: issue.fields.summary, url: issueUrl(siteUrl, issue.key), text, actor: by, at } });
  }
  for (const issue of input.approvals) {
    if (extraWaiting.has(issue.key) || isDone(issue)) continue;
    const item: WorkItem | undefined = h.items.find((i) => i.kind === 'approval' && i.key === issue.key);
    const by = userToPerson(issue.fields.reporter);
    const at = issue.fields.created;
    const text =
      by && by.accountId !== ownerId
        ? `${name(by)} is waiting for your approval${at ? ` since ${formatDate(at, today)}` : ''}.`
        : 'Your approval is still pending.';
    extraWaiting.set(issue.key, {
      rank: 2,
      line: { itemId: item?.id, key: issue.key, title: issue.fields.summary, url: item?.url ?? issueUrl(siteUrl, issue.key), text, actor: by, at },
    });
  }
  waiting.push(...extraWaiting.values());

  const counts = { closed: closed.length, decisions: decided.length, back: cameBack.length, waiting: waiting.length };
  const parts = [
    counts.closed && `${counts.closed} closed`,
    counts.decisions && plural(counts.decisions, 'decision', 'decisions'),
    counts.back && `${counts.back} came back to you`,
    counts.waiting && `${counts.waiting} waiting on you`,
  ].filter(Boolean) as string[];
  const range = formatRange(period.start, period.end, today);
  const headline = parts.length
    ? `While you were out (${range}): ${parts.join(', ')}.`
    : still.length
      ? `While you were out (${range}): nothing needs you, and ${plural(still.length, 'thing', 'things')} moved along.`
      : `While you were out (${range}): it was quiet.`;

  return {
    handoverId: h.id,
    owner,
    period,
    headline,
    waitingOnYou: sortLines(waiting),
    cameBack: sortLines(cameBack),
    decided: sortLines(decided),
    closed: sortLines(closed),
    stillWithCover: sortLines(still),
    quiet: sortLines(quiet),
    generatedAt: input.now,
    ...(mainCover(h) ? { cover: mainCover(h) } : {}),
  };
}

/** The person covering most included items; ties and no covers fall back to the default cover. */
export function mainCover(h: Handover): Person | undefined {
  const counts = new Map<string, { p: Person; n: number }>();
  for (const i of h.items) {
    if (!i.include || i.kind === 'approval' || !i.cover || i.cover.accountId === h.owner.accountId) continue;
    const c = counts.get(i.cover.accountId) ?? { p: i.cover, n: 0 };
    c.n++;
    counts.set(i.cover.accountId, c);
  }
  let best: { p: Person; n: number } | undefined;
  for (const c of counts.values()) {
    if (!best || c.n > best.n || (c.n === best.n && c.p.accountId === h.defaultCover?.accountId)) best = c;
  }
  return best?.p ?? h.defaultCover;
}
