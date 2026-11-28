// Baton's backend operations, shared by the Custom UI resolvers and the Rovo actions.
// Identity always comes from the invocation context (caller.accountId), never from a payload.
// Writes to Jira/Confluence run as the user (asUser) except the honest "Demo:" comments (asApp).
import type { Handover, IssueBrief, ItemPatch, PassResult, Person, Reason, Recap, WorkItem } from '../core/types';
import type { JiraIssue } from '../core/raw';
import { doc, mention, p, t } from '../core/adf';
import { Repo } from '../core/repo';
import { buildRecap } from '../core/recap';
import { planTakeBack } from '../core/takeback';
import { issueHandoverComment, pageHandoverComment, renderHandoverPage, returnedStatusHtml, thanksComment } from '../core/render';
import { KvsStore } from './kvsStore';
import { isAuthError, mapLimit, RestError, todayUTC, addDays } from './http';
import * as jira from './jira';
import * as confluence from './confluence';
import { gatherWork, JQL } from './gather';

export const AGENT_KEY = 'baton-agent';
export const DEMO_LABEL = 'baton-demo';

export interface Caller {
  accountId: string;
  siteUrl?: string;
}

export interface Deps {
  repo: Repo;
  clock: () => Date;
}

export function defaultDeps(): Deps {
  return { repo: new Repo(new KvsStore()), clock: () => new Date() };
}

// ------------------------------------------------------------------ identity and access

/** Reads the caller from a Forge invocation context. Throws a plain error if there is none. */
export function callerFrom(context: unknown, payload?: unknown): Caller {
  const c = (context ?? {}) as { accountId?: string; siteUrl?: string; principal?: { accountId?: string } };
  const pc = ((payload ?? {}) as { context?: { accountId?: string } }).context;
  const accountId = c.accountId ?? c.principal?.accountId ?? pc?.accountId;
  if (!accountId || typeof accountId !== 'string') throw new Error('Baton could not tell who you are. Sign in to Atlassian and try again.');
  return { accountId, siteUrl: typeof c.siteUrl === 'string' ? c.siteUrl.replace(/\/$/, '') : undefined };
}

export const isOwner = (h: Handover, accountId: string): boolean => h.owner.accountId === accountId;

/** Owner, the default cover, or the cover of any item may read a handover. */
export function canRead(h: Handover, accountId: string): boolean {
  return isOwner(h, accountId) || h.defaultCover?.accountId === accountId || h.items.some((i) => i.cover?.accountId === accountId);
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

/** For reads: owner or a cover. */
export async function loadReadable(deps: Deps, id: unknown, caller: Caller): Promise<Handover> {
  const h = await loadHandover(deps, id);
  if (!canRead(h, caller.accountId)) throw new Error('This handover belongs to someone else.');
  return h;
}

let cachedSiteUrl: string | undefined;
export async function siteUrlFor(caller: Caller): Promise<string> {
  if (caller.siteUrl) return caller.siteUrl;
  if (cachedSiteUrl) return cachedSiteUrl;
  try {
    cachedSiteUrl = await jira.serverBaseUrl();
  } catch {
    cachedSiteUrl = '';
  }
  return cachedSiteUrl;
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

  const { items, sourceStatus } = await gatherWork({ owner: me, start, end, today: todayUTC(now), now: iso(now), siteUrl, defaultCover });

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
    if (patch.cover === null) delete next.cover;
    else if (patch.cover !== undefined) {
      const cover = checkPerson(patch.cover)!;
      if (cover.accountId === h.owner.accountId) throw new Error('You cannot cover your own work. Pick someone else.');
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
): { handover: Handover; saved: number; skipped: string[] } {
  const byId = new Map(h.items.map((i) => [i.id, i]));
  const skipped: string[] = [];
  let saved = 0;
  const updates = new Map<string, WorkItem>();
  for (const l of lines) {
    const item = byId.get(l?.id);
    if (!item || item.stateOfPlay.source === 'edited' || !l.stands || !l.waitingOn || !l.next) {
      skipped.push(String(l?.id ?? '?'));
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
  return { handover: { ...h, items: h.items.map((i) => updates.get(i.id) ?? i) }, saved, skipped };
}

// ------------------------------------------------------------------ act 1: pass the baton

const resultKey = (itemId: string, action: PassResult['action']): string => `${itemId}|${action}`;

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
  const h: Handover = { ...h0, passedAt: h0.passedAt ?? iso(now) };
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
      results.set(k, { itemId, action, ok: false, error: errMsg(e) });
      return false;
    }
  };
  const persist = async (): Promise<void> => {
    h.results = [...results.values()];
    await deps.repo.saveHandover(h);
  };

  try {
    // 1. The Confluence handover page (one briefing mention of the cover lives in it).
    if (!h.page) {
      await step('handover', 'page', async () => {
        const spaceId = h.spaceId ?? (await confluence.listCreatableSpaces('user', 1))[0]?.id;
        if (!spaceId) throw new Error('There is no Confluence space where you can create pages.');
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
          if (!item.cover) throw new Error('Pick a cover person first.');
          await jira.assignIssue('user', key, item.cover.accountId);
        });
        if (assigned) await step(item.id, 'watch', () => jira.addWatcher('user', key, h.owner.accountId));
      } else if (item.mode === 'watch') {
        await step(item.id, 'watch', async () => {
          if (!item.cover) throw new Error('Pick a cover person first.');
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
    });

    // 3. Pages the owner hands over: one footer comment each.
    const pages = h.items.filter((i) => i.kind === 'page' && i.include && i.mode === 'comment' && i.pageId);
    await mapLimit(pages, 3, async (item) => {
      await step(item.id, 'page_comment', () => confluence.addFooterComment('user', item.pageId!, pageHandoverComment(item, h, pageUrl)).then(() => undefined));
    });
  } catch (e) {
    await persist(); // keep the progress so a retry skips what already happened
    throw e;
  }

  // 4. Active, with indexes.
  h.status = 'active';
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

export async function runTakeBack(deps: Deps, h0: Handover, itemIds?: string[]): Promise<{ handover: Handover; results: PassResult[] }> {
  if (h0.status === 'draft') throw new Error('This handover has not been passed yet.');
  const now = deps.clock();
  const h: Handover = { ...h0 };
  const keys = h.items.filter((i) => i.kind === 'issue' && i.include && i.key).map((i) => i.key!);
  const current = keys.length ? await jira.getIssues('user', keys) : [];
  const plan = planTakeBack(h, current);
  const wanted = Array.isArray(itemIds) && itemIds.length ? new Set(itemIds) : undefined;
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
        results.push({ itemId: 'handover', action: 'page', ok: true });
      } catch (e) {
        if (isAuthError(e)) throw e;
        results.push({ itemId: 'handover', action: 'page', ok: false, error: errMsg(e) });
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
    for (const k of keys) await deps.repo.unindexIssue(k);
  }
  return { handover: h, results };
}

// ------------------------------------------------------------------ act 2: issue brief

/**
 * The handover brief for one issue. Owner and covers always; anyone else only if Jira
 * lets them see the issue (checked as the caller), since the panel sits on the issue.
 */
export async function issueBriefFor(deps: Deps, issueKey: unknown, caller: Caller): Promise<IssueBrief | null> {
  const key = checkIssueKey(issueKey);
  const h = await deps.repo.handoverForIssue(key);
  if (!h) return null;
  const item = h.items.find((i) => i.kind === 'issue' && i.key === key);
  if (!item) return null;
  if (!canRead(h, caller.accountId)) {
    const visible = await soft(jira.getIssues('user', [key], { fields: ['summary'], changelog: false }), [] as JiraIssue[]);
    if (!visible.some((i) => i.key === key)) return null;
  }
  const ledger = (await deps.repo.readLedger(h.id)).filter((e) => e.issueKey === key);
  return {
    handover: { id: h.id, owner: h.owner, start: h.start, end: h.end, status: h.status, passedAt: h.passedAt, page: h.page },
    item,
    ledger,
  };
}

// ------------------------------------------------------------------ demo data

interface DemoIssueSpec {
  summary: string;
  priority: string;
  due?: number; // days from today
  question?: string;
}

const DEMO_ISSUES: DemoIssueSpec[] = [
  { summary: 'Fix login timeout on the mobile app', priority: 'Highest', due: -4, question: 'should we roll back the timeout change or wait for the fix?' },
  { summary: 'Update the API rate limits page for partners', priority: 'High', due: 2 },
  { summary: 'Prepare the Q1 roadmap review', priority: 'Medium', due: 6, question: 'can you share the draft before the review?' },
  { summary: 'Migrate billing webhooks to v2', priority: 'High', due: 9 },
  { summary: 'Release 4.2 checklist', priority: 'Medium', due: 12 },
  { summary: 'Customer escalation: export fails for large accounts', priority: 'Highest', question: 'is there a workaround we can give the customer today?' },
  { summary: 'Clean up old feature flags', priority: 'Low' },
  { summary: 'Renew the certificate for the status page', priority: 'High', due: 5 },
];

const demoDescription = (text: string) => doc(p(t(text)));

export async function loadDemoData(deps: Deps, caller: Caller, payload: { projectKey: string; spaceId?: string }): Promise<{ created: string[] }> {
  const projectKey = typeof payload?.projectKey === 'string' ? payload.projectKey.trim().toUpperCase() : '';
  if (!/^[A-Z][A-Z0-9_]{0,49}$/.test(projectKey)) throw new Error('Pick a project for the demo issues.');
  const existing = await deps.repo.getDemo();
  if (existing?.issueKeys?.length || existing?.pageId) throw new Error('Demo data is already loaded. Remove it first.');
  const me = await jira.myself('user');
  if (me.accountId !== caller.accountId) throw new Error('Baton could not confirm who you are. Reload the page.');
  const today = todayUTC(deps.clock());
  const issueType = await jira.pickIssueType('user', projectKey);
  const state = { issueKeys: [] as string[], projectKey, pageId: undefined as string | undefined };
  const created: string[] = [];
  const keys: (string | undefined)[] = [];

  for (const spec of DEMO_ISSUES) {
    const fields: Record<string, unknown> = {
      project: { key: projectKey },
      issuetype: { id: issueType.id },
      summary: `Demo: ${spec.summary}`,
      description: demoDescription('Demo issue created by Baton so you can try a handover. Remove it from Baton > Settings.'),
      labels: [DEMO_LABEL],
      assignee: { accountId: me.accountId },
      ...(spec.due !== undefined ? { duedate: addDays(today, spec.due) } : {}),
    };
    let issue: { key: string } | undefined;
    try {
      issue = await jira.createIssue('user', { ...fields, priority: { name: spec.priority } });
    } catch (e) {
      if (isAuthError(e)) throw e;
      if (e instanceof RestError && e.status === 400) {
        // The project may not allow priority, due date or assignee on create: retry with the basics.
        const basic = { ...fields };
        delete basic.duedate;
        delete basic.assignee;
        try {
          issue = await jira.createIssue('user', basic);
          await jira.assignIssue('user', issue.key, me.accountId).catch(() => undefined);
        } catch (e2) {
          if (isAuthError(e2)) throw e2;
          if (!created.length) throw new Error(`Baton could not create demo issues in ${projectKey}: ${errMsg(e2)}`);
        }
      } else if (!created.length) {
        throw new Error(`Baton could not create demo issues in ${projectKey}: ${errMsg(e)}`);
      }
    }
    keys.push(issue?.key);
    if (issue) {
      created.push(issue.key);
      state.issueKeys.push(issue.key);
      await deps.repo.setDemo({ ...state });
    }
  }

  // One "blocks" link: the billing migration blocks the release checklist.
  if (keys[3] && keys[4]) await soft(jira.linkBlocks('user', keys[3], keys[4]), undefined);

  // Questions to the user, posted by the app account and plainly marked "Demo:".
  for (let i = 0; i < DEMO_ISSUES.length; i++) {
    const q = DEMO_ISSUES[i].question;
    const key = keys[i];
    if (!q || !key) continue;
    await soft(jira.addComment('app', key, doc(p(t('Demo: '), mention(me.accountId, me.displayName), t(', ' + q)))), undefined);
  }

  // One Confluence page owned by the user, with an open footer comment from the app.
  try {
    const spaceId = payload.spaceId ?? (await confluence.listCreatableSpaces('user', 1))[0]?.id;
    if (spaceId) {
      const page = await confluence.createPage('user', {
        spaceId,
        title: `Demo: Payments on-call runbook (${today})`,
        storageHtml:
          '<p>Demo page created by Baton so you can try a handover. Remove it from Baton &gt; Settings.</p>' +
          '<h2>On call</h2><ul><li><p>Check the payments dashboard every morning.</p></li><li><p>Escalate failed payouts to the finance channel.</p></li></ul>',
      });
      state.pageId = page.id;
      await deps.repo.setDemo({ ...state });
      created.push(page.title ?? 'Demo page');
      await soft(
        confluence.addFooterComment('app', page.id, '<p>Demo: Who is on call over the holidays? Can you confirm the rota before you go?</p>'),
        undefined,
      );
    }
  } catch (e) {
    if (isAuthError(e)) throw e;
    // Confluence is optional for the demo; the Jira issues still work.
  }
  return { created };
}

export async function removeDemoData(deps: Deps): Promise<{ removed: number }> {
  const demo = await deps.repo.getDemo();
  if (!demo) return { removed: 0 };
  let removed = 0;
  const keys = demo.issueKeys ?? [];
  const issues = keys.length ? await jira.getIssues('user', keys, { fields: ['labels'], changelog: false }) : [];
  const failed: string[] = [];
  for (const issue of issues) {
    if (!(issue.fields.labels ?? []).includes(DEMO_LABEL)) continue; // only ever delete Baton's demo issues
    try {
      await jira.deleteIssue('user', issue.key);
      removed++;
    } catch (e) {
      if (isAuthError(e)) throw e;
      try {
        await jira.deleteIssue('app', issue.key);
        removed++;
      } catch {
        failed.push(issue.key);
      }
    }
    await deps.repo.unindexIssue(issue.key);
  }
  let pageLeft: string | undefined;
  if (demo.pageId) {
    try {
      await confluence.deletePage('user', demo.pageId);
      removed++;
    } catch (e) {
      if (isAuthError(e)) throw e;
      if (!(e instanceof RestError && e.status === 404)) pageLeft = demo.pageId;
    }
  }
  await deps.repo.setDemo(failed.length || pageLeft ? { issueKeys: failed, pageId: pageLeft, projectKey: demo.projectKey } : undefined);
  if (failed.length) throw new Error(`Removed ${removed}. Baton could not delete ${failed.join(', ')}; delete them in Jira or ask an admin.`);
  return { removed };
}
