// Cover suggestion. Pure. See docs/DESIGN.md "Cover suggestion".
import { adfToText } from './adf';
import { demoWho } from './demo';
import type { JiraIssue, JiraUser, RawPage } from './raw';
import { fmtDate, issueUsers, sortedComments, toMs, toPerson } from './signals';
import type { GatherContext } from './signals';
import type { CoverCandidate, ISODate, IssueMode, PageMode, Person, WorkItem } from './types';

class Board {
  private map = new Map<string, CoverCandidate>();
  private at = new Map<string, number>();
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

  /** `at` (ms) is when the evidence happened: equal scores rank the most recent first, then the order added. */
  add(person: Person | undefined, points: number, reason: string, at = 0): void {
    if (!person || !this.eligible(person.accountId)) return;
    const known = this.users.get(person.accountId);
    const p = known ? (toPerson(known) ?? person) : person;
    const existing = this.map.get(person.accountId);
    if (existing) {
      existing.score += points;
      existing.reasons.push(reason);
      this.at.set(person.accountId, Math.max(this.at.get(person.accountId) ?? 0, at));
    } else {
      this.map.set(person.accountId, { person: p, score: points, reasons: [reason] });
      this.at.set(person.accountId, at);
    }
  }

  top(n = 3): CoverCandidate[] {
    // Array.prototype.sort is stable: after score and recency, ties keep the order the sources were added in.
    const when = (c: CoverCandidate): number => this.at.get(c.person.accountId) ?? 0;
    return [...this.map.values()].sort((a, b) => b.score - a.score || when(b) - when(a)).slice(0, n);
  }
}

const sameName = (a: string | undefined, b: string | undefined): boolean => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

/** Points for the assignee right before the owner, and for each one before that. */
const POINTS_PREVIOUS = 4;
const POINTS_EARLIER = 1;

export function suggestIssueCovers(issue: JiraIssue, ctx: GatherContext): CoverCandidate[] {
  const users = issueUsers(issue);
  const board = new Board(ctx, users);
  const ownerId = ctx.owner.accountId;
  const ownerName = ctx.owner.displayName;

  // Previous assignees from the changelog, weighted by recency: the assignee right before the owner got it
  // (+4) is the one who knows the work; the project's default assignee or anyone earlier counts +1 each.
  // Each person is dated by the last time they lost the issue.
  const left = new Map<string, { name: string; at: ISODate }>();
  const known = new Map<string, Person>(); // names for resolving a demo comment's "on behalf of"
  let immediate: string | undefined;
  let lastLoser: string | undefined;
  const histories = [...(issue.changelog?.histories ?? [])].sort((a, b) => toMs(a.created) - toMs(b.created));
  for (const h of histories) {
    for (const item of h.items) {
      if (item.field.toLowerCase() !== 'assignee') continue;
      const toName = typeof item.toString === 'string' ? item.toString : undefined; // (`toString` is also an Object method)
      if (item.to && toName) known.set(item.to, { accountId: item.to, displayName: toName });
      if (item.from && item.fromString) known.set(item.from, { accountId: item.from, displayName: item.fromString });
      if (!item.from) continue;
      left.set(item.from, { name: item.fromString ?? users.get(item.from)?.displayName ?? 'A previous assignee', at: h.created });
      if (item.from !== ownerId) lastLoser = item.from;
      const toOwner = item.to ? item.to === ownerId : sameName(toName, ownerName);
      if (toOwner && item.from !== ownerId) immediate = item.from;
    }
  }
  // The owner was never assigned through the changelog (a changelog trimmed or reassigned later): the latest loser stands in.
  immediate ??= lastLoser;
  for (const [id, info] of left) {
    const first = id === immediate;
    board.add({ accountId: id, displayName: info.name }, first ? POINTS_PREVIOUS : POINTS_EARLIER, `Was assignee until ${fmtDate(info.at, ctx.today)}`, toMs(info.at));
  }

  // Comment authors (+2 per comment, cap +6). Baton's demo comments are posted by the app "on behalf of" a
  // colleague: credit that colleague when they can be found among the people on the issue or the demo's colleagues.
  const resolvable: Person[] = [...users.values()].filter((u) => u.accountType === undefined || u.accountType === 'atlassian').flatMap((u) => toPerson(u) ?? []);
  resolvable.push(...known.values(), ...(ctx.demoColleagues ?? []));
  const counts = new Map<string, { person: Person | undefined; n: number; at: number }>();
  for (const c of sortedComments(issue)) {
    let person = toPerson(c.author);
    if (c.author.accountType === 'app') {
      const who = demoWho(adfToText(c.body));
      person = who ? resolvable.find((r) => sameName(r.displayName, who)) : undefined; // otherwise skip it
    }
    if (!person) continue;
    const e = counts.get(person.accountId);
    if (e) {
      e.n += 1;
      e.at = Math.max(e.at, toMs(c.created));
    } else counts.set(person.accountId, { person, n: 1, at: toMs(c.created) });
  }
  for (const { person, n, at } of counts.values()) {
    board.add(person, Math.min(2 * n, 6), n === 1 ? 'Commented once' : `Commented ${n} times`, at);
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
