// Baton's backend operations, shared by the Custom UI resolvers and the Rovo actions.
// Identity always comes from the invocation context (caller.accountId), never from a payload.
// Writes to Jira/Confluence run as the user (asUser) except the honest "Demo:" comments (asApp).
import type { Handover, IssueBrief, ItemPatch, LedgerEntry, PassResult, Person, Reason, Recap, TakeBackPlan, WorkItem } from '../core/types';
import type { JiraIssue } from '../core/raw';
import { adfMentions, adfToText, doc, excerpt, mention, p, t, type AdfDoc } from '../core/adf';
import { dedupeEntries, readComment, tidyEntries, userToPerson } from '../core/ledger';
import { DEMO_LABEL, demoPerson } from '../core/demo';
import { findItemById } from '../core/ids';
import { Repo, type DemoState } from '../core/repo';
import { buildRecap } from '../core/recap';
import { planTakeBack } from '../core/takeback';
import { modeForCover } from '../core/cover';
import { issueHandoverComment, pageHandoverComment, renderHandoverPage, returnedStatusHtml, thanksComment } from '../core/render';
import { KvsStore } from './kvsStore';
import { isAuthError, mapLimit, RestError, todayUTC, addDays } from './http';
import * as jira from './jira';
import * as confluence from './confluence';
import { gatherWork, JQL } from './gather';

export const AGENT_KEY = 'baton-agent';
export { DEMO_LABEL };

export interface Caller {
  accountId: string;
  siteUrl?: string;
  cloudId?: string;
}

export interface Deps {
  repo: Repo;
  clock: () => Date;
}

export function defaultDeps(): Deps {
  return { repo: new Repo(new KvsStore()), clock: () => new Date() };
}

// ------------------------------------------------------------------ identity and access

/**
 * Reads the caller from a Forge invocation context only (never from the payload, which the
 * client or the agent controls). Throws a plain error if there is none.
 */
export function callerFrom(context: unknown): Caller {
  const c = (context ?? {}) as { accountId?: string; siteUrl?: string; cloudId?: string; principal?: { accountId?: string } };
  const source = typeof c.accountId === 'string' && c.accountId ? 'context.accountId' : typeof c.principal?.accountId === 'string' && c.principal.accountId ? 'context.principal.accountId' : undefined;
  const accountId = source === 'context.accountId' ? c.accountId : source ? c.principal?.accountId : undefined;
  console.log(`Baton caller: resolved from ${source ?? 'nothing'}`); // the source name only, never the id
  if (!accountId || typeof accountId !== 'string') throw new Error('Baton could not tell who you are. Sign in to Atlassian and try again.');
  return {
    accountId,
    siteUrl: typeof c.siteUrl === 'string' ? c.siteUrl.replace(/\/$/, '') : undefined,
    ...(typeof c.cloudId === 'string' && c.cloudId ? { cloudId: c.cloudId } : {}),
  };
}

export const isOwner = (h: Handover, accountId: string): boolean => h.owner.accountId === accountId;

/**
 * What one person may see of a handover (DESIGN "Who sees what"): the owner sees all of it; the
 * default cover sees every included item; an item cover sees only the included items they cover.
 * Nobody but the owner sees a draft, and someone who covers nothing sees nothing (undefined).
 */
export function scopeFor(h: Handover, accountId: string): Handover | undefined {
  if (isOwner(h, accountId)) return h;
  if (h.status === 'draft') return undefined;
  const isDefault = h.defaultCover?.accountId === accountId;
  const items = h.items.filter((i) => i.include && (isDefault || i.cover?.accountId === accountId));
  if (!isDefault && !items.length) return undefined;
  const ids = new Set(items.map((i) => i.id));
  return { ...h, items, ...(h.results ? { results: h.results.filter((r) => r.itemId === 'page' || ids.has(r.itemId)) } : {}) };
}

export function canRead(h: Handover, accountId: string): boolean {
  return scopeFor(h, accountId) !== undefined;
}

const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const KEY_RE = /^[A-Z][A-Z0-9_]{0,49}-\d{1,9}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function checkId(id: unknown): string {
  if (typeof id !== 'string' || !ID_RE.test(id)) throw new Error('That handover id is not valid.');
  return id;
}

export function checkIssueKey(key: unknown): string {
  const k = typeof key === 'string' ? key.trim().toUpperCase() : '';
  if (!KEY_RE.test(k)) throw new Error(`"${String(key)}" is not a Jira issue key (like PROJ-12).`);
  return k;
}

function checkDate(d: unknown, what: string): string {
  if (typeof d !== 'string' || !DATE_RE.test(d) || Number.isNaN(Date.parse(d))) throw new Error(`${what} must be a date like 2026-12-23.`);
  return d;
}

function checkPerson(x: unknown): Person | undefined {
  if (x == null) return undefined;
  const p = x as Person;
  if (typeof p.accountId !== 'string' || !p.accountId || typeof p.displayName !== 'string') throw new Error('The cover person is not valid.');
  return { accountId: p.accountId, displayName: p.displayName.slice(0, 200), avatarUrl: typeof p.avatarUrl === 'string' ? p.avatarUrl : undefined };
}

export async function loadHandover(deps: Deps, id: unknown): Promise<Handover> {
  const h = await deps.repo.getHandover(checkId(id));
  if (!h) throw new Error('Baton could not find that handover. It may have been discarded.');
  return h;
}

/** For owner actions: the caller must be the person who handed over. */
export async function loadOwned(deps: Deps, id: unknown, caller: Caller): Promise<Handover> {
  const h = await loadHandover(deps, id);
  if (!isOwner(h, caller.accountId)) throw new Error('Only the person who handed this work over can do that.');
  return h;
}

/** For reads: owner or a cover. Returns only the part of the handover the caller may see (scopeFor). */
export async function loadReadable(deps: Deps, id: unknown, caller: Caller): Promise<Handover> {
  const h = await loadHandover(deps, id);
  const scoped = scopeFor(h, caller.accountId);
  if (!scoped) throw new Error('This handover belongs to someone else.');
  return scoped;
}

/** Site URL per site (cloudId): one Forge runtime may serve several installations. Failures are not cached. */
const siteUrlCache = new Map<string, string>();
export async function siteUrlFor(caller: Caller): Promise<string> {
  if (caller.siteUrl) return caller.siteUrl;
  const cached = caller.cloudId ? siteUrlCache.get(caller.cloudId) : undefined;
  if (cached) return cached;
  try {
    const url = await jira.serverBaseUrl();
    if (url && caller.cloudId) siteUrlCache.set(caller.cloudId, url);
    return url ?? '';
  } catch {
    return '';
  }
}

const iso = (d: Date): string => d.toISOString();

/** Rethrow consent errors, swallow the rest into a fallback. */
function soft<T>(promise: Promise<T>, fallback: T): Promise<T> {
  return promise.catch((e) => {
    if (isAuthError(e)) throw e;
    return fallback;
  });
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

// ------------------------------------------------------------------ act 1: gather and edit

export interface GatherPayload {
  reason: Reason;
  start: string;
  end?: string;
  defaultCover?: Person;
  note?: string;
}

export async function gatherHandover(deps: Deps, caller: Caller, payload: GatherPayload): Promise<Handover> {
  const reason = payload?.reason;
  if (reason !== 'leave' && reason !== 'role_change' && reason !== 'leaving') throw new Error('Pick a reason: leave, role change or leaving.');
  const start = checkDate(payload.start, 'The start date');
  let end: string | undefined;
  if (reason !== 'leaving') {
    if (payload.end) {
      end = checkDate(payload.end, 'The back date');
      if (end < start) throw new Error('The back date is before the start date.');
    } else if (reason === 'leave') throw new Error('Add the date you are back.');
  }
  const defaultCover = checkPerson(payload.defaultCover);
  const me = await jira.myself('user');
  if (me.accountId !== caller.accountId) throw new Error('Baton could not confirm who you are. Reload the page.');
  if (defaultCover?.accountId === me.accountId) throw new Error('Pick someone other than yourself as cover.');
  const now = deps.clock();
  const siteUrl = await siteUrlFor(caller);

  const demoState = await soft(deps.repo.getDemo(), undefined);
  const demoColleagues = demoState?.colleagues;
  // The owner's own demo set, still on the site: only its items start included (the pass acts on included items only).
  const ownDemo = !!demoState && demoState.createdBy === me.accountId && (demoState.issueKeys.length > 0 || !!demoState.pageId);
  // Nobody else on the site: no cover can be picked, so the template does not tell the owner to pick one.
  const alone = !defaultCover && (await soft(jira.searchUsers('user', '', 11).then((p) => !p.some((x) => x.accountId !== me.accountId)), false));
  const { items, sourceStatus } = await gatherWork({
    owner: me, start, end, today: todayUTC(now), now: iso(now), siteUrl, defaultCover, demoColleagues,
    ...(ownDemo ? { demo: { pageId: demoState?.pageId } } : {}),
    ...(alone ? { alone: true } : {}),
  });
  const demoOnly = ownDemo && items.some((i) => !i.include);

  const idx = await deps.repo.getOwnerIndex(me.accountId);
  if (idx.draftId) {
    const old = await deps.repo.getHandover(idx.draftId);
    if (old && old.status === 'draft' && isOwner(old, me.accountId)) await deps.repo.deleteHandover(old.id);
  }
  const h: Handover = {
    id: deps.repo.newId(),
    owner: me,
    reason,
    start,
    ...(end ? { end } : {}),
    ...(payload.note ? { note: String(payload.note).slice(0, 500) } : {}),
    ...(defaultCover ? { defaultCover } : {}),
    status: 'draft',
    ...(demoOnly ? { demoOnly: true } : {}),
    createdAt: iso(now),
    items,
    sourceStatus,
  };
  await deps.repo.saveHandover(h);
  await deps.repo.setOwnerIndex(me.accountId, { ...idx, draftId: h.id });
  return h;
}

const trimLine = (s: unknown, max = 300): string => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Apply UI patches to a draft (pure apart from the clock value). Unknown ids are ignored. */
export function applyPatches(h: Handover, patches: ItemPatch[], now: string): Handover {
  if (!Array.isArray(patches)) throw new Error('Nothing to update.');
  const byId = new Map(patches.map((x) => [x?.id, x]));
  const items = h.items.map((item): WorkItem => {
    const patch = byId.get(item.id);
    if (!patch) return item;
    const next: WorkItem = { ...item };
    if (patch.cover === null) {
      delete next.cover;
      if (patch.mode === undefined) next.mode = 'none'; // no cover, nothing to do: Baton only records it
    } else if (patch.cover !== undefined) {
      const cover = checkPerson(patch.cover)!;
      if (cover.accountId === h.owner.accountId) throw new Error('You cannot cover your own work. Pick someone else.');
      // The first cover on an item that had none turns "Baton only records it" into the usual action.
      if (!item.cover && item.mode === 'none' && patch.mode === undefined) next.mode = modeForCover(item, cover, h.owner.accountId);
      next.cover = cover;
    }
    if (patch.mode !== undefined) {
      const allowed = item.kind === 'page' ? ['comment', 'none'] : item.kind === 'approval' ? ['none'] : ['assign', 'watch', 'none'];
      if (!allowed.includes(patch.mode)) throw new Error(`"${patch.mode}" is not a valid choice for ${item.key ?? item.title}.`);
      next.mode = patch.mode;
    }
    if (patch.include !== undefined) next.include = !!patch.include;
    if (patch.stateOfPlay) {
      const s = patch.stateOfPlay;
      next.stateOfPlay = {
        ...item.stateOfPlay,
        ...(s.stands !== undefined ? { stands: trimLine(s.stands) } : {}),
        ...(s.waitingOn !== undefined ? { waitingOn: trimLine(s.waitingOn) } : {}),
        ...(s.next !== undefined ? { next: trimLine(s.next) } : {}),
        ...(s.riskNote !== undefined ? { riskNote: trimLine(s.riskNote) || undefined } : {}),
        source: 'edited',
        updatedAt: now,
      };
    }
    return next;
  });
  return { ...h, items };
}

/** Rovo's lines for many items. User edits win: items with source 'edited' are skipped. */
export function applyRovoLines(
  h: Handover,
  lines: { id: string; stands: string; waitingOn: string; next: string; riskNote?: string }[],
  now: string,
): { handover: Handover; saved: number; skipped: string[]; unknown: string[]; edited: string[] } {
  const skipped: string[] = [];
  const unknown: string[] = [];
  const edited: string[] = [];
  let saved = 0;
  const updates = new Map<string, WorkItem>();
  for (const l of lines) {
    // The agent often mangles ids ("issue:page:123", "MSD-22", "123"): findItemById maps them to the real item.
    const item = findItemById(h.items, l?.id);
    if (!item) {
      unknown.push(String(l?.id ?? '?'));
      skipped.push(String(l?.id ?? '?'));
      continue;
    }
    if (item.stateOfPlay.source === 'edited') {
      edited.push(item.id);
      skipped.push(item.id);
      continue;
    }
    if (!l.stands || !l.waitingOn || !l.next) {
      skipped.push(item.id);
      continue;
    }
    updates.set(item.id, {
      ...item,
      stateOfPlay: {
        stands: trimLine(l.stands, 200),
        waitingOn: trimLine(l.waitingOn, 200),
        next: trimLine(l.next, 200),
        ...(l.riskNote ? { riskNote: trimLine(l.riskNote, 200) } : {}),
        source: 'rovo',
        updatedAt: now,
      },
    });
    saved++;
  }
  return { handover: { ...h, items: h.items.map((i) => updates.get(i.id) ?? i) }, saved, skipped, unknown, edited };
}

// ------------------------------------------------------------------ act 1: pass the baton

const resultKey = (itemId: string, action: PassResult['action']): string => `${itemId}|${action}`;
const PASS_LOCK_MS = 60_000;
export const CONFLUENCE_SKIPPED = 'Skipped: Confluence is not available, so Baton did not create the handover page.';
export const NO_COVER_SKIPPED = 'Skipped: no cover was chosen for this item, so Baton only recorded it.';

/** Thrown inside a pass step to leave that step out on purpose: recorded as skipped, not as a failure. */
class SkipStep extends Error {}

/**
 * Pass the baton (DESIGN Act 1 step 6). Idempotent: actions already recorded as ok are skipped,
 * so retryFailed simply runs this again. Order: handover page, then per issue comment, assign
 * (+ owner as watcher) or watch, property; then page comments; then status active and indexes.
 */
export async function runPass(deps: Deps, h0: Handover, siteUrl: string): Promise<Handover> {
  if (h0.status === 'returned') throw new Error('This handover is closed. Start a new one.');
  const idx = await deps.repo.getOwnerIndex(h0.owner.accountId);
  if (idx.activeId && idx.activeId !== h0.id) throw new Error('You already have an active handover. Take your work back first.');
  const now = deps.clock();
  const today = todayUTC(now);
  // A second click (or a retry) while a pass is still running would redo the same steps: refuse it.
  // passStartedAt is cleared when a pass ends, so a stale value (a run that died) expires after 60 s.
  if (h0.passStartedAt && now.getTime() - Date.parse(h0.passStartedAt) < PASS_LOCK_MS) {
    throw new Error('Baton is already passing this handover. Wait a minute, then reload the page.');
  }
  const h: Handover = { ...h0, passedAt: h0.passedAt ?? iso(now), passStartedAt: iso(now) };
  const results = new Map<string, PassResult>();
  for (const r of h0.results ?? []) results.set(resultKey(r.itemId, r.action), r);

  const step = async (itemId: string, action: PassResult['action'], fn: () => Promise<void>): Promise<boolean> => {
    const k = resultKey(itemId, action);
    if (results.get(k)?.ok) return true;
    try {
      await fn();
      results.set(k, { itemId, action, ok: true });
      return true;
    } catch (e) {
      if (isAuthError(e)) throw e;
      results.set(k, e instanceof SkipStep ? { itemId, action, ok: false, skipped: true, error: e.message } : { itemId, action, ok: false, error: errMsg(e) });
      return false;
    }
  };
  // Saves run one at a time (items finish in parallel), each with every result so far, so an
  // interrupted pass leaves its progress stored and a retry skips the steps already done.
  let saving: Promise<void> = Promise.resolve();
  const persist = (): Promise<void> => {
    saving = saving
      .catch(() => undefined)
      .then(async () => {
        h.results = [...results.values()];
        await deps.repo.saveHandover(h);
      });
    return saving;
  };
  await persist(); // records passStartedAt before any write to Jira or Confluence

  try {
    // 1. The Confluence handover page (one briefing mention of the cover lives in it).
    if (!h.page) {
      await step('page', 'page', async () => {
        let spaceId = h.spaceId;
        if (!spaceId) {
          try {
            spaceId = (await confluence.listCreatableSpaces('user', 1))[0]?.id;
          } catch (e) {
            if (isAuthError(e)) throw e;
          }
        }
        // No Confluence (or no space the user can create in): skip the page, the Jira steps still run.
        if (!spaceId) throw new SkipStep(CONFLUENCE_SKIPPED);
        const rendered = renderHandoverPage(h, { today, siteUrl });
        let page: confluence.V2Page;
        try {
          page = await confluence.createPage('user', { spaceId, title: rendered.title, storageHtml: rendered.storageHtml });
        } catch (e) {
          // Titles must be unique in a space; try once more with the time added.
          if (!(e instanceof RestError) || (e.status !== 400 && e.status !== 409)) throw e;
          page = await confluence.createPage('user', { spaceId, title: `${rendered.title} (${iso(now).slice(11, 16)} UTC)`, storageHtml: rendered.storageHtml });
        }
        h.spaceId = spaceId;
        h.page = { id: page.id, url: confluence.wikiUrl(siteUrl, page._links?.webui), title: page.title ?? rendered.title };
      });
      await persist();
    }
    const pageUrl = h.page?.url;

    // 2. Issues.
    const issues = h.items.filter((i) => i.kind === 'issue' && i.include && i.key);
    await mapLimit(issues, 4, async (item) => {
      const key = item.key!;
      await step(item.id, 'comment', () => jira.addComment('user', key, issueHandoverComment(item, h, pageUrl)).then(() => undefined));
      if (item.mode === 'assign') {
        const assigned = await step(item.id, 'assign', async () => {
          if (!item.cover) throw new SkipStep(NO_COVER_SKIPPED);
          await jira.assignIssue('user', key, item.cover.accountId);
        });
        if (assigned) await step(item.id, 'watch', () => jira.addWatcher('user', key, h.owner.accountId));
      } else if (item.mode === 'watch') {
        await step(item.id, 'watch', async () => {
          if (!item.cover) throw new SkipStep(NO_COVER_SKIPPED);
          await jira.addWatcher('user', key, item.cover.accountId);
        });
      }
      await step(item.id, 'property', () =>
        jira.setIssueProperty('user', key, {
          handoverId: h.id,
          ownerId: h.owner.accountId,
          coverId: item.cover?.accountId ?? null,
          mode: item.mode,
          start: h.start,
          end: h.end ?? null,
          pageId: h.page?.id ?? null,
        }),
      );
      await deps.repo.indexIssue(key, h.id);
      await persist();
    });

    // 3. Pages the owner hands over: one footer comment each.
    const pages = h.items.filter((i) => i.kind === 'page' && i.include && i.mode === 'comment' && i.pageId);
    await mapLimit(pages, 3, async (item) => {
      await step(item.id, 'page_comment', () => confluence.addFooterComment('user', item.pageId!, pageHandoverComment(item, h, pageUrl)).then(() => undefined));
      await persist();
    });
  } catch (e) {
    delete h.passStartedAt;
    await persist(); // keep the progress so a retry skips what already happened
    throw e;
  }

  // 4. Active, with indexes.
  h.status = 'active';
  delete h.passStartedAt;
  await persist();
  await deps.repo.setOwnerIndex(h.owner.accountId, { ...idx, activeId: h.id, draftId: idx.draftId === h.id ? undefined : idx.draftId });
  const covers = new Set(h.items.filter((i) => i.include && i.kind !== 'approval' && i.cover).map((i) => i.cover!.accountId));
  covers.delete(h.owner.accountId);
  for (const c of covers) await deps.repo.addCovering(c, h.id);
  return h;
}

// ------------------------------------------------------------------ act 3: recap and take back

export async function computeRecap(deps: Deps, h: Handover, siteUrl: string): Promise<Recap> {
  if (h.status === 'draft') throw new Error('This handover has not been passed yet, so there is nothing to catch up on.');
  const now = deps.clock();
  const since = (h.passedAt ?? h.start).slice(0, 10);
  const keys = h.items.filter((i) => i.kind === 'issue' && i.include && i.key).map((i) => i.key!);
  const [current, newlyAssigned, mentioned, approvals, ledger] = await Promise.all([
    keys.length ? soft(jira.getIssues('user', keys), [] as JiraIssue[]) : Promise.resolve([] as JiraIssue[]),
    soft(jira.searchJql('user', `assignee = currentUser() AND assignee CHANGED AFTER "${since}" ORDER BY updated DESC`, { max: 50 }), [] as JiraIssue[]),
    soft(
      jira.searchJql('user', `updated >= "${since}" AND (watcher = currentUser() OR reporter = currentUser() OR assignee = currentUser()) ORDER BY updated DESC`, {
        max: 50,
      }),
      [] as JiraIssue[],
    ),
    soft(jira.searchJql('user', JQL.approvals, { max: 50 }), [] as JiraIssue[]),
    deps.repo.readLedger(h.id),
  ]);
  return buildRecap({
    handover: h,
    ledger,
    current,
    newlyAssigned,
    mentionedUnanswered: mentioned,
    approvals,
    today: todayUTC(now),
    now: iso(now),
    siteUrl,
  });
}

/** The take-back plan from fresh issue data (owner only; the resolver checks). */
export async function takeBackPlanFor(h: Handover): Promise<TakeBackPlan> {
  if (h.status === 'draft') throw new Error('This handover has not been passed yet.');
  const keys = h.items.filter((i) => i.kind === 'issue' && i.include && i.key).map((i) => i.key!);
  const current = keys.length ? await jira.getIssues('user', keys) : [];
  return planTakeBack(h, current);
}

/** Ledger entries for a handover; the owner sees all of them, a cover only the items they cover. */
export async function ledgerFor(deps: Deps, h: Handover, caller: Caller) {
  const scoped = scopeFor(h, caller.accountId);
  if (!scoped) return [];
  const all = tidyEntries(dedupeEntries(await deps.repo.readLedger(h.id)), h.owner);
  if (isOwner(h, caller.accountId)) return all;
  const keys = new Set(scoped.items.filter((i) => i.key).map((i) => i.key!));
  return all.filter((e) => keys.has(e.issueKey));
}

export async function runTakeBack(deps: Deps, h0: Handover, itemIds?: string[]): Promise<{ handover: Handover; results: PassResult[] }> {
  if (h0.status === 'draft') throw new Error('This handover has not been passed yet.');
  const now = deps.clock();
  const h: Handover = { ...h0 };
  const keys = h.items.filter((i) => i.kind === 'issue' && i.include && i.key).map((i) => i.key!);
  const current = keys.length ? await jira.getIssues('user', keys) : [];
  const plan = planTakeBack(h, current);
  const wanted = Array.isArray(itemIds) ? new Set(itemIds) : undefined; // [] means nothing to take back: only close the handover
  const steps = plan.steps.filter((s) => s.action === 'reassign_to_owner' && (!wanted || wanted.has(s.itemId)));
  const byId = new Map(h.items.map((i) => [i.id, i]));
  const results: PassResult[] = [];

  await mapLimit(steps, 4, async (s) => {
    const item = byId.get(s.itemId);
    if (!item?.key) return;
    try {
      await jira.assignIssue('user', item.key, h.owner.accountId);
      results.push({ itemId: item.id, action: 'unassign_back', ok: true });
    } catch (e) {
      if (isAuthError(e)) throw e;
      results.push({ itemId: item.id, action: 'unassign_back', ok: false, error: errMsg(e) });
      return;
    }
    try {
      await jira.addComment('user', item.key, thanksComment(h, item));
      results.push({ itemId: item.id, action: 'thanks_comment', ok: true });
    } catch (e) {
      if (isAuthError(e)) throw e;
      results.push({ itemId: item.id, action: 'thanks_comment', ok: false, error: errMsg(e) });
    }
  });

  if (h.status === 'active') {
    h.status = 'returned';
    h.returnedAt = iso(now);
    if (h.page) {
      try {
        await confluence.appendToPage('user', h.page.id, returnedStatusHtml(h, todayUTC(now)), 'Returned');
        results.push({ itemId: 'page', action: 'page', ok: true });
      } catch (e) {
        if (isAuthError(e)) throw e;
        results.push({ itemId: 'page', action: 'page', ok: false, error: errMsg(e) });
      }
    }
    await deps.repo.saveHandover(h);
    const idx = await deps.repo.getOwnerIndex(h.owner.accountId);
    await deps.repo.setOwnerIndex(h.owner.accountId, {
      ...idx,
      activeId: idx.activeId === h.id ? undefined : idx.activeId,
      history: [...(idx.history ?? []).filter((x) => x !== h.id), h.id],
    });
    const covers = new Set(h.items.map((i) => i.cover?.accountId).filter((x): x is string => !!x));
    for (const c of covers) await deps.repo.removeCovering(c, h.id);
    for (const k of keys) await deps.repo.unindexIssueIf(k, h.id); // a later handover may own the key now
  }
  return { handover: h, results };
}

// ------------------------------------------------------------------ act 2: issue brief

/**
 * The handover brief for one issue. The owner, the default cover and this item's cover always;
 * anyone else (other covers included) only if Jira lets them see the issue (checked as the
 * caller), since the panel sits on the issue. Nobody but the owner sees a draft.
 */
export async function issueBriefFor(deps: Deps, issueKey: unknown, caller: Caller): Promise<IssueBrief | null> {
  const key = checkIssueKey(issueKey);
  const h = await deps.repo.handoverForIssue(key);
  if (!h) return null;
  const item = h.items.find((i) => i.kind === 'issue' && i.key === key);
  if (!item) return null;
  if (h.status === 'draft' && !isOwner(h, caller.accountId)) return null;
  const trusted = isOwner(h, caller.accountId) || h.defaultCover?.accountId === caller.accountId || item.cover?.accountId === caller.accountId;
  if (!trusted) {
    const visible = await soft(jira.getIssues('user', [key], { fields: ['summary'], changelog: false }), [] as JiraIssue[]);
    if (!visible.some((i) => i.key === key)) return null;
  }
  const ledger = tidyEntries(dedupeEntries((await deps.repo.readLedger(h.id)).filter((e) => e.issueKey === key)), h.owner);
  const viewer: IssueBrief['viewer'] = isOwner(h, caller.accountId) ? 'owner' : trusted ? 'cover' : 'other';
  return {
    handover: { id: h.id, owner: h.owner, start: h.start, end: h.end, status: h.status, passedAt: h.passedAt, page: h.page },
    item,
    ledger,
    today: todayUTC(deps.clock()),
    viewer,
  };
}

// ------------------------------------------------------------------ demo data

/** One step of a demo operation: the UI lists these so a half-loaded demo is never silent. */
export interface DemoStep {
  step: string;
  ok: boolean;
  key?: string; // issue key or page id the step is about
  skipped?: boolean; // left out on purpose (not a failure): `error` then says why
  error?: string;
}

async function runStep<T>(steps: DemoStep[], step: string, key: string | undefined, fn: () => Promise<T>): Promise<T | undefined> {
  try {
    const out = await fn();
    steps.push({ step, ok: true, ...(key ? { key } : {}) });
    return out;
  } catch (e) {
    if (isAuthError(e)) throw e;
    steps.push({ step, ok: false, ...(key ? { key } : {}), error: errMsg(e) });
    return undefined;
  }
}

interface DemoIssueSpec {
  summary: string;
  priority: string;
  due?: number; // days from today: overdue (<0), before a leave that starts in 3 days (0..2), during the 12-day leave (3..15), none
  question?: string; // asked by the previous assignee ("on behalf of"), mentioning the user
}

const DEMO_ISSUES: DemoIssueSpec[] = [
  { summary: 'Fix login timeout on the mobile app', priority: 'Highest', due: -4, question: 'can you confirm whether we roll back the timeout change or wait for the fix?' },
  { summary: 'Update the API rate limits page for partners', priority: 'High', due: 2 },
  { summary: 'Prepare the Q1 roadmap review', priority: 'Medium', due: 6, question: 'can you share the draft before the review?' },
  { summary: 'Migrate billing webhooks to v2', priority: 'High', due: 9, question: 'can you confirm the retry limit before Friday?' },
  { summary: 'Release 4.2 checklist', priority: 'Medium', due: 12 },
  { summary: 'Customer escalation: export fails for large accounts', priority: 'Highest', question: 'is there a workaround we can give the customer today?' },
  { summary: 'Clean up old feature flags', priority: 'Low' },
  { summary: 'Renew the certificate for the status page', priority: 'High', due: 5 },
];
const BLOCKER_INDEX = 3; // the billing migration blocks the release checklist
const BLOCKED_INDEX = 4;
export const DEMO_PAGE_TITLE = 'Demo: Checkout retry design';

const demoDescription = (text: string) => doc(p(t(text)));
const onBehalf = (name: string): string => `Demo: (on behalf of ${name}) `;
const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export async function loadDemoData(
  deps: Deps,
  caller: Caller,
  payload: { projectKey: string; spaceId?: string },
): Promise<{ created: string[]; colleagues: string[]; steps: DemoStep[] }> {
  const projectKey = typeof payload?.projectKey === 'string' ? payload.projectKey.trim().toUpperCase() : '';
  if (!/^[A-Z][A-Z0-9_]{0,49}$/.test(projectKey)) throw new Error('Pick a project for the demo issues.');
  const spaceIn = payload.spaceId === undefined || payload.spaceId === null || payload.spaceId === '' ? undefined : String(payload.spaceId);
  if (spaceIn !== undefined && !/^\d{1,20}$/.test(spaceIn)) throw new Error('That Confluence space is not valid.');
  const existing = await deps.repo.getDemo();
  if (existing?.issueKeys?.length || existing?.pageId) {
    if (existing.createdBy && existing.createdBy !== caller.accountId) throw new Error('Someone else loaded the demo data on this site. Only they can remove it.');
    throw new Error('Demo data is already loaded. Remove it first.');
  }
  const me = await jira.myself('user');
  if (me.accountId !== caller.accountId) throw new Error('Baton could not confirm who you are. Reload the page.');
  const today = todayUTC(deps.clock());
  const issueType = await jira.pickIssueType('user', projectKey);
  const steps: DemoStep[] = [];
  const state: DemoState = { issueKeys: [], projectKey, createdBy: me.accountId };
  const created: string[] = [];
  const keys: (string | undefined)[] = [];

  // 2-3 seeded colleagues: active Atlassian accounts that can be assigned in this project, not the caller.
  const people = (await runStep(steps, 'Find colleagues', undefined, () => jira.assignableUsers('user', projectKey, 20))) ?? [];
  const colleagues = people.filter((x) => x.accountId !== me.accountId).slice(0, 3);
  state.colleagues = colleagues;
  const colleagueFor = (i: number): Person | undefined => (colleagues.length ? colleagues[i % colleagues.length] : undefined);

  for (let i = 0; i < DEMO_ISSUES.length; i++) {
    const spec = DEMO_ISSUES[i];
    const fields: Record<string, unknown> = {
      project: { key: projectKey },
      issuetype: { id: issueType.id },
      summary: `Demo: ${spec.summary}`,
      description: demoDescription('Demo issue created by Baton so you can try a handover. Remove it from Baton > Demo data.'),
      labels: [DEMO_LABEL],
      ...(spec.due !== undefined ? { duedate: addDays(today, spec.due) } : {}),
    };
    // Created with the colleague as assignee when the API allows it, so the project's default assignee never
    // owns the issue (and never shows up in the changelog as a "previous assignee"). A 400 falls back step by step:
    // without the assignee (the two-step flow below), then without priority and due date.
    const colleague = colleagueFor(i);
    const attempts: { body: Record<string, unknown>; withColleague: boolean }[] = [];
    if (colleague) attempts.push({ body: { ...fields, priority: { name: spec.priority }, assignee: { accountId: colleague.accountId } }, withColleague: true });
    attempts.push({ body: { ...fields, priority: { name: spec.priority } }, withColleague: false });
    const basic = { ...fields };
    delete basic.duedate;
    attempts.push({ body: basic, withColleague: false });

    let issue: { key: string } | undefined;
    let colleagueOnCreate = false;
    for (let a = 0; a < attempts.length; a++) {
      try {
        issue = await jira.createIssue('user', attempts[a]!.body);
        colleagueOnCreate = attempts[a]!.withColleague;
        break;
      } catch (e) {
        if (isAuthError(e)) throw e;
        if (e instanceof RestError && e.status === 400 && a < attempts.length - 1) continue; // the project may not allow it: retry with less
        if (!created.length) throw new Error(`Baton could not create demo issues in ${projectKey}: ${errMsg(e)}`);
        steps.push({ step: `Create issue ${i + 1}`, ok: false, error: errMsg(e) });
        break;
      }
    }
    keys.push(issue?.key);
    if (!issue) continue;
    const key = issue.key;
    created.push(key);
    state.issueKeys.push(key);
    await deps.repo.setDemo({ ...state });
    steps.push({ step: `Create issue ${i + 1}`, ok: true, key });

    // The colleague owns it first, then it moves to the user: the changelog gets a real previous assignee.
    if (colleague && !colleagueOnCreate) await runStep(steps, `Assign to ${colleague.displayName}`, key, () => jira.assignIssue('user', key, colleague.accountId));
    await runStep(steps, 'Assign to you', key, () => jira.assignIssue('user', key, me.accountId));
  }

  const blocker = keys[BLOCKER_INDEX];
  const blocked = keys[BLOCKED_INDEX];
  if (blocker && blocked) await runStep(steps, 'Link: blocks', blocker, () => jira.linkBlocks('user', blocker, blocked));

  // Questions to the user, posted by the app account on behalf of the colleague, plainly marked "Demo:".
  for (let i = 0; i < DEMO_ISSUES.length; i++) {
    const q = DEMO_ISSUES[i].question;
    const key = keys[i];
    if (!q || !key) continue;
    const who = colleagueFor(i)?.displayName ?? 'a colleague';
    await runStep(steps, 'Question comment', key, () => jira.addComment('app', key, doc(p(t(onBehalf(who)), mention(me.accountId, me.displayName), t(' ' + capital(q))))));
  }

  // One Confluence page owned by the user, with an open footer comment from the app.
  try {
    const spaceId = spaceIn ?? (await confluence.listCreatableSpaces('user', 1))[0]?.id;
    if (!spaceId) steps.push({ step: 'Create page', ok: false, error: 'There is no Confluence space where you can create pages.' });
    else {
      const input = {
        spaceId,
        title: DEMO_PAGE_TITLE,
        storageHtml:
          '<p>Demo page created by Baton so you can try a handover. Remove it from Baton &gt; Demo data.</p>' +
          '<h2>Retries</h2><ul><li><p>Failed card payments are retried by the checkout service.</p></li><li><p>Proposal: 3 retries, 10 minutes apart, then notify the customer.</p></li></ul>' +
          '<h2>Open question</h2><p>Is 3 enough for slow EU banks?</p>',
      };
      let page: confluence.V2Page | undefined;
      try {
        page = await confluence.createPage('user', input);
      } catch (e) {
        if (isAuthError(e)) throw e;
        // Titles are unique per space: a second try with the date added covers a leftover page.
        if (e instanceof RestError && (e.status === 400 || e.status === 409)) {
          try {
            page = await confluence.createPage('user', { ...input, title: `${DEMO_PAGE_TITLE} (${today})` });
          } catch (e2) {
            if (isAuthError(e2)) throw e2;
            steps.push({ step: 'Create page', ok: false, error: errMsg(e2) });
          }
        } else steps.push({ step: 'Create page', ok: false, error: errMsg(e) });
      }
      if (page) {
        const pageId = page.id;
        state.pageId = pageId;
        await deps.repo.setDemo({ ...state });
        created.push(page.title ?? DEMO_PAGE_TITLE);
        steps.push({ step: 'Create page', ok: true, key: pageId });
        const who = colleagues[0]?.displayName ?? 'a colleague';
        await runStep(steps, 'Page comment', pageId, () =>
          confluence.addFooterComment('app', pageId, `<p>${onBehalf(who)}Should the retry limit be 3 or 5? Can you confirm before this goes to review?</p>`),
        );
      }
    }
  } catch (e) {
    if (isAuthError(e)) throw e;
    steps.push({ step: 'Create page', ok: false, error: errMsg(e) }); // Confluence is optional; the Jira issues still work
  }
  await deps.repo.setDemo({ ...state });
  return { created, colleagues: colleagues.map((c) => c.displayName), steps };
}

/**
 * Demo helper: lets a judge see act 2 and act 3 without waiting days. Owner only, an active handover
 * only, demo issues only (label baton-demo, listed in settings:demo). Comments come from the app,
 * marked "Demo:". The Done move and the hand-back run as the owner (a cover's change cannot be made
 * by the app), and Jira records them like any other change. Every step is reported.
 */
export async function simulateWhileAway(
  deps: Deps,
  caller: Caller,
  payload: { id: string },
): Promise<{ steps: DemoStep[]; ok: number; failed: number; message: string }> {
  const h = await loadOwned(deps, payload?.id, caller);
  if (h.status !== 'active') throw new Error('Pass the handover first, then Baton can simulate the time away.');
  const demo = await deps.repo.getDemo();
  const demoKeys = new Set(demo?.issueKeys ?? []);
  const items = h.items.filter((i) => i.kind === 'issue' && i.include && i.key && demoKeys.has(i.key));
  if (!items.length) throw new Error('None of the handed-over issues are Baton demo issues. Load the demo data, hand those issues over, then try again.');
  const steps: DemoStep[] = [];

  // Fresh state, so a second click does not try to close what is already closed.
  const fresh = new Map<string, JiraIssue>();
  const rows = await soft(jira.getIssues('user', items.map((i) => i.key!), { fields: ['status', 'assignee', 'labels'], changelog: false }), [] as JiraIssue[]);
  for (const x of rows) fresh.set(x.key, x);
  const live = items.filter((i) => {
    const f = fresh.get(i.key!)?.fields;
    return !!f && (f.labels ?? []).includes(DEMO_LABEL) && f.status?.statusCategory?.key !== 'done'; // the caller must be able to read it
  });
  if (!live.length) throw new Error('Every demo issue is already done. Remove the demo data and load it again to repeat the demo.');

  type Item = (typeof items)[number];
  const used = new Set<string>();
  const take = (pool: Item[], re?: RegExp): Item | undefined => {
    const hit = (re ? pool.find((i) => re.test(i.title) && !used.has(i.key!)) : undefined) ?? pool.find((i) => !used.has(i.key!));
    if (hit) used.add(hit.key!);
    return hit;
  };
  const decided = take(live, /billing webhooks/i) ?? live[0];
  const asked = take(live) ?? decided;
  const withCover = live.filter((i) => i.mode === 'assign' && !!i.cover && fresh.get(i.key!)?.fields.assignee?.accountId !== h.owner.accountId);
  const back = take(withCover) ?? withCover[0];
  const who = (i: Item): string => i.cover?.displayName ?? demo?.colleagues?.[0]?.displayName ?? 'a colleague';

  // The ledger normally fills from Jira events, but those can be dropped as self-generated (the app's
  // own comments) or as the echo of the owner's pass (changes the owner makes right after passing).
  // So each change made here is also recorded directly; readers dedupe against the event copies.
  const recorded: LedgerEntry[] = [];
  const ownerId = h.owner.accountId;
  const comment = async (step: string, key: string, body: AdfDoc): Promise<void> => {
    await runStep(steps, step, key, async () => {
      const res = await jira.addComment('app', key, body);
      // Recorded the way readers see it: "Ryan Lee (demo)" and the text without "Demo: (on behalf of ...)" and "@Owner".
      const read = readComment(userToPerson(res?.author), adfToText(body), h.owner, body);
      recorded.push({
        handoverId: h.id,
        issueKey: key,
        type: 'commented',
        at: res?.created ? new Date(res.created).toISOString() : iso(deps.clock()),
        ...(read.actor ? { actor: read.actor } : {}),
        ...(read.text ? { excerpt: excerpt(read.text, 300) } : {}),
        mentionsOwner: adfMentions(body).includes(ownerId),
      });
    });
  };

  // Two or three comments from the app: a decision, a question to the owner, a progress note.
  await comment('Decision comment', decided.key!, doc(p(t(`${onBehalf(who(decided))}Agreed: we'll go with the 3-retry limit.`))));
  await comment('Question to you', asked.key!, doc(p(t(onBehalf(who(asked))), mention(ownerId, h.owner.displayName), t(' can you confirm the date before we tell the customer?'))));
  if (back) await comment('Progress comment', back.key!, doc(p(t(`${onBehalf(who(back))}First half is done, picking up the rest tomorrow.`))));

  // One issue goes to Done.
  await runStep(steps, 'Move to Done', decided.key, async () => {
    const transitions = await jira.getTransitions('user', decided.key!);
    const done =
      transitions.find((x) => x.to?.statusCategory?.key === 'done') ?? transitions.find((x) => /^(done|closed|resolved|complete|completed)$/i.test(x.to?.name ?? x.name));
    if (!done) throw new Error(`${decided.key} has no way to Done from its current status.`);
    await jira.transitionIssue('user', decided.key!, done.id);
    const from = fresh.get(decided.key!)?.fields.status?.name;
    // The move runs as the owner (Jira's history will say so), but it stands for the cover's work: credit the cover, marked (demo).
    recorded.push({ handoverId: h.id, issueKey: decided.key!, type: 'resolved', at: iso(deps.clock()), actor: demoPerson(decided.cover ?? demo?.colleagues?.[0]), ...(from ? { from } : {}), to: done.to?.name ?? done.name });
  });

  // One issue comes back from the cover to the owner.
  if (back) {
    await runStep(steps, 'Reassign back to you', back.key, async () => {
      await jira.assignIssue('user', back.key!, ownerId);
      const fromName = fresh.get(back.key!)?.fields.assignee?.displayName ?? back.cover?.displayName;
      recorded.push({ handoverId: h.id, issueKey: back.key!, type: 'assignee_changed', at: iso(deps.clock()), actor: demoPerson(back.cover ?? demo?.colleagues?.[0]), ...(fromName ? { from: fromName } : {}), to: h.owner.displayName, toId: ownerId });
    });
  } else steps.push({ step: 'Reassign back to you', ok: false, skipped: true, error: 'Skipped: nothing was assigned to a cover.' });

  if (recorded.length) await deps.repo.appendLedger(h.id, recorded);

  const ok = steps.filter((s) => s.ok).length;
  const skipped = steps.filter((s) => s.skipped && !s.ok).length;
  const failed = steps.length - ok - skipped;
  const skipNote = skipped ? ' (Hand-back skipped: nothing was assigned to a cover.)' : '';
  return {
    steps,
    ok,
    failed,
    message: failed
      ? `Simulated ${ok} of ${ok + failed} changes. What did not work is listed below.${skipNote}`
      : `Simulated ${ok} changes.${skipNote || " They are in Baton's ledger and the Welcome back recap now."}`,
  };
}

/**
 * Removes the demo set: only the stored keys and page (never a label search, which could reach
 * real issues), only for the person who loaded it, only issues still labelled baton-demo.
 * The app-account fallback deletes an issue only if the caller is still its reporter.
 */
export async function removeDemoData(deps: Deps, caller: Caller): Promise<{ removed: number; remaining: string[]; steps: DemoStep[]; message?: string }> {
  const demo = await deps.repo.getDemo();
  if (demo?.createdBy && demo.createdBy !== caller.accountId) throw new Error('Only the person who loaded the demo data can remove it.');
  const steps: DemoStep[] = [];
  const known = new Map<string, JiraIssue>();
  const storedKeys = demo?.issueKeys ?? [];
  if (storedKeys.length) {
    const found = await runStep(steps, 'Look up demo issues', undefined, () => jira.getIssues('user', storedKeys, { fields: ['labels', 'reporter'], changelog: false }));
    for (const x of found ?? []) if (storedKeys.includes(x.key)) known.set(x.key, x);
  }

  let removed = 0;
  const remaining: string[] = [];
  for (const issue of known.values()) {
    if (!(issue.fields.labels ?? []).includes(DEMO_LABEL)) continue; // only ever delete Baton's demo issues
    // A demo set stored before createdBy existed: only the issue's reporter may remove it.
    if (!demo?.createdBy && issue.fields.reporter?.accountId !== caller.accountId) {
      remaining.push(issue.key);
      steps.push({ step: 'Delete issue', ok: false, key: issue.key, error: 'You did not create this demo issue.' });
      continue;
    }
    let gone = await runStep(steps, 'Delete issue', issue.key, () => jira.deleteIssue('user', issue.key).then(() => true as const));
    if (!gone && issue.fields.reporter?.accountId === caller.accountId) {
      // The failed attempt is recorded above; the app may still delete the caller's own demo issue.
      try {
        await jira.deleteIssue('app', issue.key);
        gone = true;
        steps.push({ step: 'Delete issue (as the app)', ok: true, key: issue.key });
      } catch (err) {
        if (isAuthError(err)) throw err;
      }
    }
    if (gone) {
      removed++;
      await deps.repo.unindexIssue(issue.key);
    } else remaining.push(issue.key);
  }
  // Stored keys the lookup did not return are already gone (deleted by hand).
  let pageLeft: string | undefined;
  if (demo?.pageId) {
    const pageId = demo.pageId;
    try {
      await confluence.deletePage('user', pageId);
      removed++;
      steps.push({ step: 'Delete page', ok: true, key: pageId });
    } catch (e) {
      if (isAuthError(e)) throw e;
      if (e instanceof RestError && e.status === 404) steps.push({ step: 'Delete page', ok: true, key: pageId });
      else {
        pageLeft = pageId;
        steps.push({ step: 'Delete page', ok: false, key: pageId, error: errMsg(e) });
      }
    }
  }
  await deps.repo.setDemo(remaining.length || pageLeft ? { ...demo, issueKeys: remaining, pageId: pageLeft } : undefined);
  const left = [...remaining, ...(pageLeft ? [`page ${pageLeft}`] : [])];
  return {
    removed,
    remaining: left,
    steps,
    ...(left.length ? { message: `Removed ${removed}. Baton could not delete ${left.join(', ')}; delete them by hand or ask an admin.` } : {}),
  };
}
