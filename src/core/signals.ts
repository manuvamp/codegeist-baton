// Signals and risk score. Pure: no Forge imports, no Date.now(). See docs/DESIGN.md "Risk score".
import { adfMentions, adfToText, excerpt } from './adf';
import type { AdfNode, JiraComment, JiraIssue, JiraUser, RawPage } from './raw';
import type { ISODate, Person, Risk, Signal } from './types';

export interface GatherContext {
  owner: Person;
  start: ISODate;
  end?: ISODate;
  today: ISODate;
  now: ISODate;
  siteUrl: string;
  defaultCover?: Person;
}

const DAY = 86_400_000;

// ---------------------------------------------------------------- dates

/** Milliseconds for a date or timestamp. Accepts Jira's "+0000" offsets. */
export function toMs(s: ISODate): number {
  const fixed = s.includes('T') ? s.replace(/([+-]\d{2})(\d{2})$/, '$1:$2') : s;
  return Date.parse(fixed);
}

/** "2026-12-23" (UTC) for a date or timestamp. */
export function dateOnly(s: ISODate): string {
  const ms = toMs(s);
  return Number.isNaN(ms) ? s.slice(0, 10) : new Date(ms).toISOString().slice(0, 10);
}

/** "Dec 23" (UTC, en-US). The year is added ("Jan 2, 2027") only when it differs from today's year. */
export function fmtDate(d: ISODate, today?: ISODate): string {
  const ms = toMs(d);
  if (Number.isNaN(ms)) return d;
  const date = new Date(ms);
  const todayMs = today ? toMs(today) : NaN;
  const withYear = !Number.isNaN(todayMs) && new Date(todayMs).getUTCFullYear() !== date.getUTCFullYear();
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' as const } : {}),
    timeZone: 'UTC',
  }).format(date);
}

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: ISODate, to: ISODate): number {
  return Math.floor((toMs(to) - toMs(from)) / DAY);
}

// ---------------------------------------------------------------- people

export function toPerson(u: JiraUser | null | undefined): Person | undefined {
  if (!u || !u.accountId) return undefined;
  const avatar = u.avatarUrls?.['48x48'] ?? (u.avatarUrls ? Object.values(u.avatarUrls)[0] : undefined);
  const person: Person = { accountId: u.accountId, displayName: u.displayName };
  if (avatar) person.avatarUrl = avatar;
  return person;
}

/** Every user the issue data mentions, by accountId (used for names and for app/inactive checks). */
export function issueUsers(issue: JiraIssue): Map<string, JiraUser> {
  const users = new Map<string, JiraUser>();
  const add = (u: JiraUser | null | undefined): void => {
    if (u && u.accountId && !users.has(u.accountId)) users.set(u.accountId, u);
  };
  add(issue.fields.assignee);
  add(issue.fields.reporter);
  issue.fields.comment?.comments.forEach((c) => add(c.author));
  issue.changelog?.histories.forEach((h) => add(h.author));
  return users;
}

// ---------------------------------------------------------------- comments

export function sortedComments(issue: JiraIssue): JiraComment[] {
  return [...(issue.fields.comment?.comments ?? [])].sort((a, b) => toMs(a.created) - toMs(b.created));
}

/** Plain text of a comment. Wiki-markup mentions become "@Name" when the name is known. */
export function commentText(body: AdfNode | string, users?: Map<string, JiraUser>): string {
  return adfToText(body).replace(/\[~accountid:([^\]]+)\]/g, (_m, id: string) => '@' + (users?.get(id)?.displayName ?? 'someone'));
}

/** True when the text ends a sentence with a question mark ("... the API?"), not "?id=5" in a URL. */
export function endsWithQuestion(text: string): boolean {
  return /\?(?=$|[\s"'”’)\]*_])/.test(text);
}

export function isWaitingOnOwner(
  issue: JiraIssue,
  ownerId: string,
): { waiting: boolean; question?: { by: Person; at: ISODate; excerpt: string } } {
  const comments = sortedComments(issue);
  if (comments.length === 0) return { waiting: false };
  const latest = comments[comments.length - 1];
  if (latest.author.accountId === ownerId) return { waiting: false };
  const ownerLatest = [...comments].reverse().find((c) => c.author.accountId === ownerId);
  if (ownerLatest && toMs(ownerLatest.created) >= toMs(latest.created)) return { waiting: false };

  const mentionsOwner = adfMentions(latest.body).includes(ownerId);
  const ownerInvolved = issue.fields.assignee?.accountId === ownerId || issue.fields.reporter?.accountId === ownerId;
  const users = issueUsers(issue);
  const text = commentText(latest.body, users);
  if (!mentionsOwner && !(ownerInvolved && endsWithQuestion(text))) return { waiting: false };
  const by = toPerson(latest.author);
  if (!by) return { waiting: false };
  return { waiting: true, question: { by, at: latest.created, excerpt: excerpt(text, 300) } };
}

// ---------------------------------------------------------------- links

type LinkedIssue = { key: string; summary: string };

const isBlocksType = (t: { name: string; outward: string }): boolean => /^blocks$/i.test(t.name) || /^blocks$/i.test(t.outward);

/** Unresolved issues this one blocks (outward "blocks" links) and unresolved issues blocking it. */
export function blockLinks(issue: JiraIssue): { blocks: LinkedIssue[]; blockedBy: LinkedIssue[] } {
  const blocks: LinkedIssue[] = [];
  const blockedBy: LinkedIssue[] = [];
  const open = (i: { fields?: { status?: { statusCategory?: { key: string } } } }): boolean => i.fields?.status?.statusCategory?.key !== 'done';
  for (const link of issue.fields.issuelinks ?? []) {
    if (!isBlocksType(link.type)) continue;
    if (link.outwardIssue && open(link.outwardIssue)) {
      blocks.push({ key: link.outwardIssue.key, summary: link.outwardIssue.fields?.summary ?? '' });
    }
    if (link.inwardIssue && open(link.inwardIssue)) {
      blockedBy.push({ key: link.inwardIssue.key, summary: link.inwardIssue.fields?.summary ?? '' });
    }
  }
  return { blocks, blockedBy };
}

// ---------------------------------------------------------------- issue signals

function listKeys(keys: string[]): string {
  if (keys.length <= 3) return keys.length === 1 ? keys[0] : keys.slice(0, -1).join(', ') + ' and ' + keys[keys.length - 1];
  return keys.slice(0, 3).join(', ') + ` and ${keys.length - 3} more`;
}

export function issueSignals(issue: JiraIssue, ctx: GatherContext, opts?: { approvalPending?: boolean }): Signal[] {
  const f = issue.fields;
  const signals: Signal[] = [];
  const done = f.status?.statusCategory?.key === 'done';

  const q = isWaitingOnOwner(issue, ctx.owner.accountId);
  if (q.waiting && q.question) {
    signals.push({
      type: 'waiting_on_you',
      points: 30,
      reason: `${q.question.by.displayName} asked you something on ${fmtDate(q.question.at, ctx.today)}`,
      at: q.question.at,
    });
  }

  if (f.duedate && !done) {
    const due = dateOnly(f.duedate);
    const today = dateOnly(ctx.today);
    const start = dateOnly(ctx.start);
    const end = ctx.end ? dateOnly(ctx.end) : undefined;
    const shown = fmtDate(due, ctx.today);
    if (due < today) {
      signals.push({ type: 'overdue', points: 30, reason: `Overdue since ${shown}`, at: due });
    } else if (due >= start && (end === undefined || due <= end)) {
      signals.push({
        type: 'due_while_away',
        points: 25,
        reason: end === undefined ? `Due ${shown}, after you leave` : `Due ${shown}, while you are away`,
        at: due,
      });
    } else if (due < start && daysBetween(due, start) <= 7) {
      signals.push({ type: 'due_soon', points: 15, reason: `Due ${shown}, before you go`, at: due });
    }
  }

  if (opts?.approvalPending) {
    signals.push({ type: 'approval_pending', points: 25, reason: 'Your approval is pending' });
  }

  const prio = f.priority?.name;
  if (prio) {
    const p = prio.trim().toLowerCase();
    if (['highest', 'blocker', 'critical'].includes(p)) signals.push({ type: 'high_priority', points: 20, reason: `${prio} priority` });
    else if (p === 'high') signals.push({ type: 'high_priority', points: 10, reason: `${prio} priority` });
  }

  const { blocks } = blockLinks(issue);
  if (blocks.length > 0) {
    signals.push({ type: 'blocking_others', points: 15, reason: `Blocks ${listKeys(blocks.map((b) => b.key))}` });
  }

  if (f.status?.statusCategory?.key === 'indeterminate') {
    signals.push({ type: 'in_progress', points: 10, reason: 'In progress' });
  }

  if (f.updated) {
    const quiet = daysBetween(f.updated, ctx.now);
    if (quiet >= 30) signals.push({ type: 'stale', points: -10, reason: `Quiet for ${quiet} days`, at: f.updated });
  }

  return signals;
}

// ---------------------------------------------------------------- page signals

/** Newest edit by someone other than the owner within the last 14 days. */
export function pageEditedByOthers(page: RawPage, ctx: GatherContext): { person: Person; at: ISODate } | undefined {
  const edits: { person: Person; at: ISODate }[] = [...(page.recentEditors ?? [])];
  if (page.lastEditedBy && page.lastEditedAt) edits.push({ person: page.lastEditedBy, at: page.lastEditedAt });
  const nowMs = toMs(ctx.now);
  const recent = edits
    .filter((e) => e.person.accountId !== ctx.owner.accountId)
    .filter((e) => {
      const ms = toMs(e.at);
      return !Number.isNaN(ms) && ms <= nowMs && nowMs - ms <= 14 * DAY;
    })
    .sort((a, b) => toMs(b.at) - toMs(a.at));
  return recent[0];
}

export function pageSignals(page: RawPage, ctx: GatherContext): Signal[] {
  const signals: Signal[] = [];
  const open = (page.openFooterComments ?? 0) + (page.openInlineComments ?? 0);
  if (open > 0) {
    signals.push({
      type: 'page_open_comments',
      points: 10,
      reason: `${open} open comment${open === 1 ? '' : 's'} on your page`,
    });
  }
  const edit = pageEditedByOthers(page, ctx);
  if (edit) {
    signals.push({
      type: 'page_recent_edits',
      points: 5,
      reason: `Edited by ${edit.person.displayName} on ${fmtDate(edit.at, ctx.today)}`,
      at: edit.at,
    });
  }
  return signals;
}

// ---------------------------------------------------------------- score

export function scoreRisk(signals: Signal[]): Risk {
  const score = Math.max(0, signals.reduce((sum, s) => sum + s.points, 0));
  const level = score >= 50 ? 'high' : score >= 25 ? 'medium' : 'low';
  return { score, level };
}
