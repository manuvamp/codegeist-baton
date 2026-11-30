// Act 1 step 2: read every source in parallel; one failing source never fails the gather.
// Each source reports a SourceStatus in plain words, then buildItems (pure) ranks the work.
import type { ISODate, Person, Source, SourceStatus, WorkItem } from '../core/types';
import type { JiraIssue, RawPage } from '../core/raw';
import { buildItems, type GatherInput } from '../core/build';
import { isWaitingOnOwner, type GatherContext } from '../core/signals';
import { isAuthError, RestError } from './http';
import * as jira from './jira';
import * as confluence from './confluence';

export interface GatherRequest {
  owner: Person;
  start: ISODate;
  end?: ISODate;
  today: ISODate;
  now: ISODate;
  siteUrl: string;
  defaultCover?: Person;
  demoColleagues?: Person[];
  demo?: { pageId?: string };
  alone?: boolean;
}

export interface GatherOutput {
  items: WorkItem[];
  sourceStatus: SourceStatus[];
  input: GatherInput;
}

export const JQL = {
  assigned: 'assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC',
  waiting:
    '(watcher = currentUser() OR reporter = currentUser()) AND assignee != currentUser() AND statusCategory != Done AND updated >= -30d ORDER BY updated DESC',
  due: (start: ISODate, end?: ISODate) =>
    `reporter = currentUser() AND statusCategory != Done AND duedate >= "${start}"${end ? ` AND duedate <= "${end}"` : ''} ORDER BY duedate ASC`,
  approvals: 'approval = myPending() ORDER BY updated DESC',
};

export const CQL_PAGES = 'type = page AND (creator = currentUser() OR contributor = currentUser()) AND lastmodified >= now("-30d") ORDER BY lastmodified DESC';

/** Plain words for a failed source. */
export function sourceError(source: Source, err: unknown): string {
  const status = err instanceof RestError ? err.status : (err as { status?: number })?.status;
  const msg = err instanceof Error ? err.message : String(err);
  switch (source) {
    case 'jsm_approval':
      if (status === 400 || status === 404) return 'Jira Service Management is not on this site, so there are no approvals to check.';
      return `Could not check your approvals: ${msg}`;
    case 'confluence_page':
    case 'confluence_task':
      if (status === 401 || status === 403 || status === 404)
        return 'Confluence is not reachable from Baton on this site, so pages and tasks were left out';
      return `Confluence did not answer: ${msg}`;
    case 'jira_assigned':
      return `Could not read the issues assigned to you: ${msg}`;
    case 'jira_waiting':
      return `Could not read the issues waiting on you: ${msg}`;
    case 'jira_due':
      return `Could not read the issues due while you are away: ${msg}`;
  }
}

interface PageBundle {
  pages: RawPage[];
  taskCount: number;
  taskError?: unknown;
}

/** C1 + C2: pages the owner wrote or edited lately, kept if they need someone; plus open tasks. */
async function gatherPages(req: GatherRequest): Promise<PageBundle> {
  const me = req.owner.accountId;
  const [hits, taskResult] = await Promise.all([
    confluence.cqlSearch('user', CQL_PAGES, 25),
    confluence.openTasksFor('user', me).then(
      (t) => ({ ok: true as const, tasks: t }),
      (e) => {
        if (isAuthError(e)) throw e;
        return { ok: false as const, error: e };
      },
    ),
  ]);
  const tasks = taskResult.ok ? taskResult.tasks : [];
  const tasksByPage = new Map<string, confluence.V2Task[]>();
  for (const t of tasks) if (t.pageId) tasksByPage.set(t.pageId, [...(tasksByPage.get(t.pageId) ?? []), t]);
  const hitMap = new Map(hits.map((h) => [h.id, h]));
  const ids = [...new Set([...hits.map((h) => h.id).slice(0, 15), ...[...tasksByPage.keys()].slice(0, 10)])];
  // Which pages are worth handing over is decided by buildItems (core keepPage), not here.
  const pages = await confluence.loadPages('user', ids, { hits: hitMap, tasksByPage, meId: me, siteUrl: req.siteUrl, now: req.now });
  return { pages, taskCount: tasks.length, taskError: taskResult.ok ? undefined : taskResult.error };
}

/**
 * Run all sources with Promise.allSettled. An auth error (user consent missing) is
 * rethrown so the platform can ask for consent; every other failure becomes a SourceStatus.
 */
export async function gatherWork(req: GatherRequest): Promise<GatherOutput> {
  const ctx: GatherContext = {
    owner: req.owner,
    start: req.start,
    end: req.end,
    today: req.today,
    now: req.now,
    siteUrl: req.siteUrl,
    defaultCover: req.defaultCover,
    ...(req.demoColleagues?.length ? { demoColleagues: req.demoColleagues } : {}),
    ...(req.demo ? { demo: req.demo } : {}),
    ...(req.alone ? { alone: true } : {}),
  };
  const [assigned, waiting, due, approvals, pages] = await Promise.allSettled([
    jira.searchJql('user', JQL.assigned, { max: 100 }),
    jira.searchJql('user', JQL.waiting, { max: 50 }),
    jira.searchJql('user', JQL.due(req.start, req.end), { max: 50 }),
    jira.searchJql('user', JQL.approvals, { max: 50 }),
    gatherPages(req),
  ]);
  for (const r of [assigned, waiting, due, approvals, pages]) {
    if (r.status === 'rejected' && isAuthError(r.reason)) throw r.reason;
  }

  const status: SourceStatus[] = [];
  const take = (source: Source, r: PromiseSettledResult<JiraIssue[]>, filter?: (i: JiraIssue) => boolean): JiraIssue[] => {
    if (r.status === 'rejected') {
      status.push({ source, ok: false, count: 0, error: sourceError(source, r.reason) });
      return [];
    }
    const list = filter ? r.value.filter(filter) : r.value;
    status.push({ source, ok: true, count: list.length });
    return list;
  };

  const input: GatherInput = {
    assigned: take('jira_assigned', assigned),
    waiting: take('jira_waiting', waiting, (i) => {
      try {
        return isWaitingOnOwner(i, req.owner.accountId).waiting;
      } catch {
        return false;
      }
    }),
    due: take('jira_due', due),
    approvals: take('jsm_approval', approvals),
    pages: [],
  };

  if (pages.status === 'rejected') {
    const err = sourceError('confluence_page', pages.reason);
    status.push({ source: 'confluence_page', ok: false, count: 0, error: err });
    status.push({ source: 'confluence_task', ok: false, count: 0, error: err });
  } else {
    input.pages = pages.value.pages;
    status.push({ source: 'confluence_page', ok: true, count: pages.value.pages.length });
    status.push(
      pages.value.taskError
        ? { source: 'confluence_task', ok: false, count: 0, error: sourceError('confluence_task', pages.value.taskError) }
        : { source: 'confluence_task', ok: true, count: pages.value.taskCount },
    );
  }

  const items = buildItems(input, ctx);
  return { items, sourceStatus: status, input };
}
