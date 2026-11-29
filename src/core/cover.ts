// Cover suggestion. Pure. See docs/DESIGN.md "Cover suggestion".
import type { JiraIssue, JiraUser, RawPage } from './raw';
import { fmtDate, issueUsers, sortedComments, toMs, toPerson } from './signals';
import type { GatherContext } from './signals';
import type { CoverCandidate, ISODate, IssueMode, PageMode, Person, WorkItem } from './types';

class Board {
  private map = new Map<string, CoverCandidate>();
  constructor(
    private ctx: GatherContext,
    private users: Map<string, JiraUser>,
  ) {}

  /** Owner, app or bot accounts, customers and inactive users are never candidates. */
  private eligible(id: string): boolean {
    if (id === this.ctx.owner.accountId) return false;
    const u = this.users.get(id);
    if (!u) return true;
    if (u.accountType !== undefined && u.accountType !== 'atlassian') return false;
    return u.active !== false;
  }

  add(person: Person | undefined, points: number, reason: string): void {
    if (!person || !this.eligible(person.accountId)) return;
    const known = this.users.get(person.accountId);
    const p = known ? (toPerson(known) ?? person) : person;
    const existing = this.map.get(person.accountId);
    if (existing) {
      existing.score += points;
      existing.reasons.push(reason);
    } else {
      this.map.set(person.accountId, { person: p, score: points, reasons: [reason] });
    }
  }

  top(n = 3): CoverCandidate[] {
    // Array.prototype.sort is stable: ties keep the order the sources were added in.
    return [...this.map.values()].sort((a, b) => b.score - a.score).slice(0, n);
  }
}

export function suggestIssueCovers(issue: JiraIssue, ctx: GatherContext): CoverCandidate[] {
  const users = issueUsers(issue);
  const board = new Board(ctx, users);

  // Previous assignees, from the changelog (+3, once per person, dated by the last time they lost it).
  const left = new Map<string, { name: string; at: ISODate }>();
  const histories = [...(issue.changelog?.histories ?? [])].sort((a, b) => toMs(a.created) - toMs(b.created));
  for (const h of histories) {
    for (const item of h.items) {
      if (item.field.toLowerCase() !== 'assignee' || !item.from) continue;
      left.set(item.from, { name: item.fromString ?? users.get(item.from)?.displayName ?? 'A previous assignee', at: h.created });
    }
  }
  for (const [id, info] of left) {
    board.add({ accountId: id, displayName: info.name }, 3, `Was assignee until ${fmtDate(info.at, ctx.today)}`);
  }

  // Comment authors (+2 per comment, cap +6).
  const counts = new Map<string, { user: JiraUser; n: number }>();
  for (const c of sortedComments(issue)) {
    const e = counts.get(c.author.accountId);
    if (e) e.n += 1;
    else counts.set(c.author.accountId, { user: c.author, n: 1 });
  }
  for (const { user, n } of counts.values()) {
    board.add(toPerson(user), Math.min(2 * n, 6), n === 1 ? 'Commented once' : `Commented ${n} times`);
  }

  board.add(toPerson(issue.fields.reporter), 1, 'Reported it');
  board.add(ctx.defaultCover, 2, 'Your default cover');
  return board.top();
}

export function suggestPageCovers(page: RawPage, ctx: GatherContext): CoverCandidate[] {
  const board = new Board(ctx, new Map());
  const edits = [...(page.recentEditors ?? [])];
  if (page.lastEditedBy && page.lastEditedAt) edits.push({ person: page.lastEditedBy, at: page.lastEditedAt });
  edits.sort((a, b) => toMs(b.at) - toMs(a.at)); // newest first, so the latest editor ranks first on ties
  const seen = new Set<string>();
  for (const e of edits) {
    if (seen.has(e.person.accountId)) continue;
    seen.add(e.person.accountId);
    board.add(e.person, 3, `Edited the page on ${fmtDate(e.at, ctx.today)}`);
  }
  board.add(ctx.defaultCover, 2, 'Your default cover');
  return board.top();
}

/**
 * Seeded and service accounts often have accountType "atlassian" but are not people
 * ("config-fy26-bot", "OneAtlassian Bitbucket"). Used to keep them out of demo colleagues and pickers.
 */
export function looksLikeBot(displayName: string | undefined): boolean {
  const n = (displayName ?? '').trim();
  if (!n) return true;
  return /(^|[\s_-])bot\d*($|[\s_-])|bitbucket|^oneatlassian|automation|integration|service account|^system$|^admin$|jira|confluence|statuspage|opsgenie/i.test(n);
}

/**
 * What Baton does with an item once it has (or loses) a cover. No cover: nothing (`none`), the work stays
 * with the owner and Baton only records it. Used when gathering and when the owner picks a cover later.
 */
export function modeForCover(item: Pick<WorkItem, 'kind' | 'facts'>, cover: Person | undefined, ownerId: string): IssueMode | PageMode {
  if (!cover || item.kind === 'approval') return 'none';
  if (item.kind === 'page') return 'comment';
  if (item.facts.assignee?.accountId === ownerId) return 'assign';
  return item.facts.assignee?.accountId === cover.accountId ? 'none' : 'watch';
}
