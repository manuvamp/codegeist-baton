// Ledger: what happened to handed-over issues while the owner was away. Pure.
import { adfMentions, adfToText, excerpt } from './adf';
import { DEMO_ID_PREFIX, demoLabel, demoWho, mentionTexts, ownerNameVariants, parseDemoComment } from './demo';
import type { JiraChangeItem, JiraEvent, JiraIssue, JiraUser } from './raw';
import type { Handover, LedgerEntry, LedgerType, Person } from './types';

const DONE_NAMES = /^(done|closed|resolved|complete|completed|cancelled|canceled|fixed|shipped|released|won'?t do)$/i;

/** Everyone the handover already knows by name: owner, covers, candidates, assignees, reporters. */
export function knownPeople(h: Handover): Map<string, Person> {
  const m = new Map<string, Person>();
  const add = (p?: Person | null): void => {
    if (p?.accountId && p.displayName && !m.has(p.accountId)) m.set(p.accountId, p);
  };
  add(h.owner);
  add(h.defaultCover);
  for (const it of h.items) {
    add(it.cover);
    add(it.facts.assignee);
    add(it.facts.reporter);
    add(it.facts.lastActivity?.by);
    add(it.facts.lastQuestion?.by);
    it.candidates.forEach((c) => add(c.person));
    it.facts.recentComments?.forEach((c) => add(c.by));
  }
  return m;
}

export function userToPerson(u: JiraUser | null | undefined): Person | undefined {
  if (!u?.accountId) return undefined;
  if (typeof u.displayName !== 'string') u = { ...u, displayName: '' };
  const avatarUrl = u.avatarUrls?.['48x48'] ?? Object.values(u.avatarUrls ?? {})[0];
  return avatarUrl ? { accountId: u.accountId, displayName: u.displayName, avatarUrl } : { accountId: u.accountId, displayName: u.displayName };
}

function resolvePerson(id: string | undefined, name: string | undefined, people: Map<string, Person>): Person | undefined {
  if (!id) return undefined;
  if (name) return { accountId: id, displayName: name };
  return people.get(id) ?? { accountId: id, displayName: '' };
}

const handedOverKeys = (h: Handover): Set<string> =>
  new Set(h.items.filter((i) => i.kind === 'issue' && i.key).map((i) => i.key as string));

interface MapCtx {
  handoverId: string;
  issueKey: string;
  at: string;
  actor?: Person;
  /** The issue's current status is in the Done category (events only know the current state). */
  currentDone?: boolean;
  currentStatusName?: string;
}

const isDoneName = (name?: string | null): boolean => !!name && DONE_NAMES.test(name.trim());

function base(ctx: MapCtx, type: LedgerType): LedgerEntry {
  const e: LedgerEntry = { handoverId: ctx.handoverId, issueKey: ctx.issueKey, type, at: ctx.at };
  if (ctx.actor) e.actor = ctx.actor;
  return e;
}

const str = (v: string | null | undefined): string | undefined => (v == null || v === '' ? undefined : v);

/** Map one changelog (a set of field changes made together) to ledger entries. */
function mapChangeItems(items: JiraChangeItem[], ctx: MapCtx): LedgerEntry[] {
  const out: LedgerEntry[] = [];
  const statusItem = items.find((i) => i.field === 'status' || i.fieldId === 'status');
  const resItem = items.find((i) => i.field === 'resolution' || i.fieldId === 'resolution');
  const withFromTo = (e: LedgerEntry, from?: string, to?: string): LedgerEntry => {
    if (from) e.from = from;
    if (to) e.to = to;
    return e;
  };
  const sFrom = str(statusItem?.fromString);
  const sTo = str(statusItem?.toString);

  if (resItem && (str(resItem.to) || str(resItem.toString))) {
    out.push(withFromTo(base(ctx, 'resolved'), sFrom, sTo ?? str(resItem.toString)));
  } else if (resItem) {
    out.push(withFromTo(base(ctx, 'reopened'), sFrom ?? str(resItem.fromString), sTo));
  } else if (statusItem) {
    const toDone =
      isDoneName(sTo) || (!!ctx.currentDone && (!ctx.currentStatusName || ctx.currentStatusName === sTo));
    if (toDone) out.push(withFromTo(base(ctx, 'resolved'), sFrom, sTo));
    else if (isDoneName(sFrom)) out.push(withFromTo(base(ctx, 'reopened'), sFrom, sTo));
    else out.push(withFromTo(base(ctx, 'status_changed'), sFrom, sTo));
  }

  for (const it of items) {
    const field = it.fieldId ?? it.field;
    if (field === 'assignee' || it.field === 'assignee') {
      const e = withFromTo(base(ctx, 'assignee_changed'), str(it.fromString), str(it.toString));
      if (str(it.to)) e.toId = it.to as string;
      out.push(e);
    } else if (field === 'priority' || it.field === 'priority') {
      out.push(withFromTo(base(ctx, 'priority_changed'), str(it.fromString), str(it.toString)));
    } else if (field === 'duedate' || it.field === 'duedate') {
      out.push(withFromTo(base(ctx, 'due_changed'), str(it.from) ?? str(it.fromString), str(it.to) ?? str(it.toString)));
    }
  }
  return out;
}

/**
 * Baton's demo comments are posted by the app "on behalf of" a seeded colleague. Name that colleague,
 * marked "(demo)", so the recap reads "Ryan Lee (demo) asked you" instead of "Baton asked you".
 * The accountId stays the app's, so de-duplication against other copies still works.
 */
export function demoActor(actor: Person | undefined, text: string | undefined): Person | undefined {
  const who = demoWho(text?.trim());
  if (!who || !actor) return actor;
  return { ...actor, displayName: demoLabel(who) };
}

/**
 * The actor and the excerpt of a comment as people should read them: a demo comment loses its
 * "Demo: (on behalf of X)" prefix and the leading "@Owner", and is credited to "X (demo)".
 */
export function readComment(actor: Person | undefined, text: string, owner: Person, body?: Parameters<typeof mentionTexts>[0]): { actor?: Person; text: string } {
  const demo = parseDemoComment(text, ownerNameVariants(owner, body ? mentionTexts(body, owner.accountId) : []));
  if (!demo) return { actor, text };
  return { actor: actor ? { ...actor, displayName: demoLabel(demo.who) } : actor, text: demo.body };
}

/** `readComment` over stored entries (older ones kept the "Demo: (on behalf of X)" prefix in their excerpt). */
export function tidyEntries(entries: LedgerEntry[], owner: Person): LedgerEntry[] {
  return entries.map((e) => {
    if (e.type !== 'commented' || !e.excerpt) return e;
    const r = readComment(e.actor, e.excerpt, owner);
    return r.text === e.excerpt && r.actor === e.actor ? e : { ...e, excerpt: r.text, ...(r.actor ? { actor: r.actor } : {}) };
  });
}

/**
 * The simulation makes its changes as the owner (a cover's change cannot be made by the app), so Jira's
 * history names the owner. Where a simulated ledger entry (same issue and type within 2 minutes) credits a
 * demo cover, the recap uses that actor instead: the owner did not do it while away, the demo cover did.
 */
export function preferDemoActors(entries: LedgerEntry[], ledger: LedgerEntry[], ownerId: string): LedgerEntry[] {
  const demos = ledger.filter((l) => l.actor?.accountId.startsWith(DEMO_ID_PREFIX));
  if (!demos.length) return entries;
  return entries.map((e) => {
    if (e.actor?.accountId !== ownerId) return e;
    const match = demos.find((d) => d.issueKey === e.issueKey && d.type === e.type && Math.abs(Date.parse(d.at) - Date.parse(e.at)) <= 120_000);
    return match?.actor ? { ...e, actor: match.actor } : e;
  });
}

/**
 * A comment restricted to a role or group, or a JSM internal note. Baton shows handover data to
 * covers who may not be allowed to read it, so such comments are never quoted or scanned.
 */
export function isRestrictedComment(c: { visibility?: { type: string; value: string } | null; jsdPublic?: boolean } | null | undefined): boolean {
  return !!c && (!!c.visibility || c.jsdPublic === false);
}

function commentEntry(
  ctx: MapCtx,
  body: Parameters<typeof adfToText>[0],
  owner: Person,
  restricted = false,
): LedgerEntry {
  if (restricted) return base(ctx, 'commented'); // that someone commented, never what they wrote
  const read = readComment(ctx.actor, adfToText(body), owner, body);
  const e = base({ ...ctx, actor: read.actor }, 'commented');
  if (read.text) e.excerpt = excerpt(read.text, 300);
  e.mentionsOwner = adfMentions(body).includes(owner.accountId);
  return e;
}

/** Map one Jira product event to ledger entries. Events on issues outside the handover give []. */
export function eventToEntries(event: JiraEvent, handover: Handover): LedgerEntry[] {
  const key = event.issue?.key;
  if (!key || !handedOverKeys(handover).has(key)) return [];
  const people = knownPeople(handover);
  const actorId = event.user?.accountId ?? event.atlassianId;
  const actor = resolvePerson(actorId, event.user?.displayName, people);
  const at =
    typeof event.timestamp === 'number'
      ? new Date(event.timestamp).toISOString()
      : (event.comment?.created ?? event.issue.fields?.updated ?? '');
  const fields = event.issue.fields;
  const ctx: MapCtx = {
    handoverId: handover.id,
    issueKey: key,
    at,
    actor,
    currentDone: fields?.status?.statusCategory?.key === 'done',
    currentStatusName: fields?.status?.name,
  };

  const out: LedgerEntry[] = [];
  if (event.eventType === 'avi:jira:commented:issue' && event.comment) {
    // Product events carry only the comment author's accountId (no displayName): name them from the handover.
    const ca = event.comment.author;
    const author = ca?.accountId ? resolvePerson(ca.accountId, ca.displayName, people) : actor;
    out.push(commentEntry({ ...ctx, actor: author, at: event.comment.created ?? at }, event.comment.body, handover.owner, isRestrictedComment(event.comment)));
    return out;
  }

  const items = event.changelog?.items ?? [];
  out.push(...mapChangeItems(items, ctx));

  if (event.eventType === 'avi:jira:assigned:issue' && !out.some((e) => e.type === 'assignee_changed')) {
    const a = fields?.assignee;
    const e = base(ctx, 'assignee_changed');
    if (a) {
      e.to = a.displayName;
      e.toId = a.accountId;
    }
    out.push(e);
  }
  return out;
}

/** Ledger entries rebuilt from an issue's changelog and comments, only after handover.passedAt. */
export function historyToEntries(issue: JiraIssue, handover: Handover): LedgerEntry[] {
  if (!handover.passedAt || !handedOverKeys(handover).has(issue.key)) return [];
  const since = Date.parse(handover.passedAt);
  const after = (iso: string): boolean => Date.parse(iso) > since;
  const currentDone = issue.fields.status?.statusCategory?.key === 'done';
  const histories = [...(issue.changelog?.histories ?? [])]
    .filter((hh) => after(hh.created))
    .sort((a, b) => Date.parse(a.created) - Date.parse(b.created));
  const out: LedgerEntry[] = [];
  histories.forEach((hh, idx) => {
    const isLast = idx === histories.length - 1 || !histories.slice(idx + 1).some((x) => x.items.some((i) => i.field === 'status'));
    out.push(
      ...mapChangeItems(hh.items, {
        handoverId: handover.id,
        issueKey: issue.key,
        at: hh.created,
        actor: userToPerson(hh.author),
        // Only the last status change can be judged against the current Done category.
        currentDone: currentDone && isLast,
        currentStatusName: issue.fields.status?.name,
      }),
    );
  });
  for (const c of issue.fields.comment?.comments ?? []) {
    if (!after(c.created)) continue;
    out.push(
      commentEntry(
        { handoverId: handover.id, issueKey: issue.key, at: c.created, actor: userToPerson(c.author) },
        c.body,
        handover.owner,
        isRestrictedComment(c),
      ),
    );
  }
  return out.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

const richness = (e: LedgerEntry): number =>
  (e.actor?.accountId ? 2 : 0) +
  (e.actor?.displayName ? 2 : 0) +
  (e.from ? 1 : 0) +
  (e.to ? 1 : 0) +
  (e.toId ? 1 : 0) +
  (e.excerpt ? 1 + e.excerpt.length / 1000 : 0) +
  (e.mentionsOwner !== undefined ? 1 : 0);

const sameText = (a?: string, b?: string): boolean => {
  if (!a || !b) return true;
  const n = (s: string): string => s.replace(/…$/, '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 60);
  return n(a) === n(b);
};

function isDuplicate(a: LedgerEntry, b: LedgerEntry): boolean {
  if (a.issueKey !== b.issueKey || a.type !== b.type) return false;
  if (Math.abs(Date.parse(a.at) - Date.parse(b.at)) > 120_000) return false;
  // Two different people, or two different changes, are two events even inside 2 minutes.
  if (a.actor?.accountId && b.actor?.accountId && a.actor.accountId !== b.actor.accountId) return false;
  if (a.to && b.to && a.to !== b.to) return false;
  return sameText(a.excerpt, b.excerpt);
}

/** Keep the richer copy; fill fields it lacks (a named actor first of all) from the other. */
function mergeEntries(a: LedgerEntry, b: LedgerEntry): LedgerEntry {
  const [rich, poor] = richness(b) > richness(a) ? [b, a] : [a, b];
  const merged: LedgerEntry = { ...poor, ...rich, at: rich.at };
  if (!rich.actor?.displayName && poor.actor?.displayName) merged.actor = poor.actor;
  return merged;
}

/** Same issueKey+type within 2 minutes is one event: keep the richer copy. Sorted by `at` ascending. */
export function dedupeEntries(entries: LedgerEntry[]): LedgerEntry[] {
  const sorted = [...entries].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const kept: LedgerEntry[] = [];
  for (const e of sorted) {
    const i = kept.findIndex((k) => isDuplicate(k, e));
    if (i < 0) kept.push(e);
    else kept[i] = mergeEntries(kept[i], e);
  }
  return kept.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
