// Typed Jira Cloud REST helpers. Every function takes the actor: 'user' (asUser, from
// UI resolvers and Rovo actions) or 'app' (asApp, from triggers and demo comments).
// Scopes: read:jira-work, write:jira-work, read:jira-user (see manifest.yml).
import { route } from '@forge/api';
import type { Person } from '../core/types';
import type { AdfNode, JiraIssue, JiraUser } from '../core/raw';
import type { AdfDoc } from '../core/adf';
import { call, type Actor } from './http';
import { looksLikeBot } from '../core/cover';

export const ISSUE_FIELDS = [
  'summary',
  'status',
  'priority',
  'duedate',
  'assignee',
  'reporter',
  'issuelinks',
  'comment',
  'updated',
  'created',
  'project',
  'issuetype',
  'labels',
  'resolutiondate',
];

export const HANDOVER_PROPERTY = 'baton.handover';

export function jiraPerson(u: JiraUser | null | undefined): Person | undefined {
  if (!u?.accountId) return undefined;
  return { accountId: u.accountId, displayName: u.displayName || 'Someone', avatarUrl: u.avatarUrls?.['48x48'] };
}

/** POST /rest/api/3/search/jql with fields + changelog, paginated by nextPageToken. */
export async function searchJql(actor: Actor, jql: string, opts: { max?: number; fields?: string[]; changelog?: boolean } = {}): Promise<JiraIssue[]> {
  const max = opts.max ?? 100;
  const out: JiraIssue[] = [];
  let nextPageToken: string | undefined;
  do {
    const body: Record<string, unknown> = {
      jql,
      fields: opts.fields ?? ISSUE_FIELDS,
      maxResults: Math.min(100, max - out.length),
    };
    if (opts.changelog !== false) body.expand = 'changelog';
    if (nextPageToken) body.nextPageToken = nextPageToken;
    const res = await call<{ issues?: JiraIssue[]; nextPageToken?: string; isLast?: boolean }>(actor, 'jira', route`/rest/api/3/search/jql`, 'Jira search', {
      method: 'POST',
      body,
    });
    out.push(...(res?.issues ?? []));
    nextPageToken = res?.isLast ? undefined : res?.nextPageToken;
  } while (nextPageToken && out.length < max);
  return out.slice(0, max);
}

/** Issues by key via POST /rest/api/3/issue/bulkfetch (missing or hidden keys are skipped, not errors). */
export async function getIssues(actor: Actor, keys: string[], opts: { fields?: string[]; changelog?: boolean } = {}): Promise<JiraIssue[]> {
  const unique = [...new Set(keys)];
  const out: JiraIssue[] = [];
  for (let i = 0; i < unique.length; i += 100) {
    const chunk = unique.slice(i, i + 100);
    const res = await call<{ issues?: JiraIssue[] }>(actor, 'jira', route`/rest/api/3/issue/bulkfetch`, 'Reading issues', {
      method: 'POST',
      body: { issueIdsOrKeys: chunk, fields: opts.fields ?? ISSUE_FIELDS, expand: opts.changelog === false ? [] : ['changelog'] },
    });
    out.push(...(res?.issues ?? []));
  }
  return out;
}

export async function addComment(actor: Actor, key: string, body: AdfDoc | AdfNode): Promise<{ id: string; created?: string; author?: JiraUser }> {
  return call<{ id: string; created?: string; author?: JiraUser }>(actor, 'jira', route`/rest/api/3/issue/${key}/comment`, `Commenting on ${key}`, { method: 'POST', body: { body } });
}

export async function assignIssue(actor: Actor, key: string, accountId: string | null): Promise<void> {
  await call(actor, 'jira', route`/rest/api/3/issue/${key}/assignee`, `Assigning ${key}`, { method: 'PUT', body: { accountId } });
}

/** Body is the bare JSON string of the accountId. */
export async function addWatcher(actor: Actor, key: string, accountId: string): Promise<void> {
  await call(actor, 'jira', route`/rest/api/3/issue/${key}/watchers`, `Adding a watcher to ${key}`, { method: 'POST', body: JSON.stringify(accountId) });
}

export async function setIssueProperty(actor: Actor, key: string, value: unknown, propertyKey = HANDOVER_PROPERTY): Promise<void> {
  await call(actor, 'jira', route`/rest/api/3/issue/${key}/properties/${propertyKey}`, `Saving the handover note on ${key}`, { method: 'PUT', body: value });
}

export async function getIssueProperty<T>(actor: Actor, key: string, propertyKey = HANDOVER_PROPERTY): Promise<T | undefined> {
  try {
    const res = await call<{ value?: T }>(actor, 'jira', route`/rest/api/3/issue/${key}/properties/${propertyKey}`, `Reading the handover note on ${key}`);
    return res?.value;
  } catch (e) {
    if ((e as { status?: number }).status === 404) return undefined;
    throw e;
  }
}

export async function deleteIssueProperty(actor: Actor, key: string, propertyKey = HANDOVER_PROPERTY): Promise<void> {
  try {
    await call(actor, 'jira', route`/rest/api/3/issue/${key}/properties/${propertyKey}`, `Removing the handover note on ${key}`, { method: 'DELETE' });
  } catch (e) {
    if ((e as { status?: number }).status !== 404) throw e;
  }
}

/** GET /rest/api/3/user/search: active Atlassian accounts only (no apps, no customers). */
export async function searchUsers(actor: Actor, query: string, max = 10): Promise<Person[]> {
  // An empty query lists the site's users (the form uses it to tell whether anyone besides you exists).
  const users = query
    ? await call<JiraUser[]>(actor, 'jira', route`/rest/api/3/user/search?query=${query}&maxResults=${50}`, 'Searching people')
    : await call<JiraUser[]>(actor, 'jira', route`/rest/api/3/users/search?maxResults=${50}`, 'Listing people');
  return (users ?? [])
    .filter((u) => (u.accountType ?? 'atlassian') === 'atlassian' && u.active !== false && !looksLikeBot(u.displayName))
    .slice(0, max)
    .map((u) => jiraPerson(u)!)
    .filter(Boolean);
}

/** GET /rest/api/3/user/assignable/search: active Atlassian accounts that can be assigned issues in a project (no apps, no customers). */
export async function assignableUsers(actor: Actor, projectKey: string, max = 20): Promise<Person[]> {
  const users = await call<JiraUser[]>(actor, 'jira', route`/rest/api/3/user/assignable/search?project=${projectKey}&maxResults=${50}`, `Listing people in ${projectKey}`);
  return (users ?? [])
    .filter((u) => (u.accountType ?? 'atlassian') === 'atlassian' && u.active !== false && !looksLikeBot(u.displayName))
    .slice(0, max)
    .map((u) => jiraPerson(u)!)
    .filter(Boolean);
}

export interface Transition { id: string; name: string; to?: { name?: string; statusCategory?: { key?: string } } }

/** GET /rest/api/3/issue/{key}/transitions: the moves the actor may make now. */
export async function getTransitions(actor: Actor, key: string): Promise<Transition[]> {
  const res = await call<{ transitions?: Transition[] }>(actor, 'jira', route`/rest/api/3/issue/${key}/transitions`, `Reading the workflow of ${key}`);
  return res?.transitions ?? [];
}

export async function transitionIssue(actor: Actor, key: string, transitionId: string): Promise<void> {
  await call(actor, 'jira', route`/rest/api/3/issue/${key}/transitions`, `Moving ${key}`, { method: 'POST', body: { transition: { id: transitionId } } });
}

/** GET /rest/api/3/user/bulk: names for account IDs (Confluence only gives IDs). */
export async function bulkUsers(actor: Actor, accountIds: string[]): Promise<Map<string, Person>> {
  const map = new Map<string, Person>();
  const ids = [...new Set(accountIds.filter(Boolean))];
  for (let i = 0; i < ids.length; i += 90) {
    const qs = new URLSearchParams();
    ids.slice(i, i + 90).forEach((id) => qs.append('accountId', id));
    qs.set('maxResults', '100');
    const res = await call<{ values?: JiraUser[] }>(actor, 'jira', route`/rest/api/3/user/bulk?${qs}`, 'Looking up people');
    for (const u of res?.values ?? []) {
      const p = jiraPerson(u);
      if (p) map.set(p.accountId, p);
    }
  }
  return map;
}

export async function myself(actor: Actor = 'user'): Promise<Person> {
  const u = await call<JiraUser>(actor, 'jira', route`/rest/api/3/myself`, 'Reading your profile');
  const p = jiraPerson(u);
  if (!p) throw new Error('Baton could not read your Jira profile.');
  return p;
}

export async function serverBaseUrl(): Promise<string> {
  const info = await call<{ baseUrl?: string }>('app', 'jira', route`/rest/api/3/serverInfo`, 'Reading the site address');
  return (info?.baseUrl ?? '').replace(/\/$/, '');
}

/** Projects where the caller can create issues (GET /rest/api/3/project/search?action=create). */
export async function listCreatableProjects(actor: Actor = 'user'): Promise<{ key: string; name: string; projectTypeKey?: string }[]> {
  const res = await call<{ values?: { key: string; name: string; projectTypeKey?: string }[] }>(
    actor,
    'jira',
    route`/rest/api/3/project/search?action=${'create'}&maxResults=${50}&orderBy=${'name'}`,
    'Listing projects',
  );
  return (res?.values ?? []).map((p) => ({ key: p.key, name: p.name, ...(p.projectTypeKey ? { projectTypeKey: p.projectTypeKey } : {}) }));
}

/** A standard (non-subtask) issue type for the project, preferring "Task". */
export async function pickIssueType(actor: Actor, projectKey: string): Promise<{ id: string; name: string }> {
  const res = await call<{ issueTypes?: { id: string; name: string; subtask?: boolean }[]; createMetaIssueType?: { id: string; name: string; subtask?: boolean }[] }>(
    actor,
    'jira',
    route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`,
    `Reading issue types of ${projectKey}`,
  );
  const types = (res?.issueTypes ?? res?.createMetaIssueType ?? []).filter((t) => !t.subtask);
  const pick = types.find((t) => t.name === 'Task') ?? types.find((t) => t.name !== 'Epic') ?? types[0];
  if (!pick) throw new Error(`You cannot create issues in ${projectKey}. Pick another project.`);
  return { id: pick.id, name: pick.name };
}

export async function createIssue(actor: Actor, fields: Record<string, unknown>): Promise<{ id: string; key: string }> {
  return call<{ id: string; key: string }>(actor, 'jira', route`/rest/api/3/issue`, 'Creating an issue', { method: 'POST', body: { fields } });
}

/** outwardKey blocks inwardKey. */
export async function linkBlocks(actor: Actor, outwardKey: string, inwardKey: string): Promise<void> {
  await call(actor, 'jira', route`/rest/api/3/issueLink`, `Linking ${outwardKey} to ${inwardKey}`, {
    method: 'POST',
    // Jira's POST /issueLink is inverted for Blocks: the issue in inwardIssue ends up "blocks" the one in
    // outwardIssue (verified live 2026-11-28: outward=MP-8, inward=MP-9 gave "MP-9 blocks MP-8").
    body: { type: { name: 'Blocks' }, inwardIssue: { key: outwardKey }, outwardIssue: { key: inwardKey } },
  });
}

export async function deleteIssue(actor: Actor, key: string): Promise<void> {
  await call(actor, 'jira', route`/rest/api/3/issue/${key}`, `Deleting ${key}`, { method: 'DELETE' });
}

/** Quote a value for JQL. */
export function jqlString(s: string): string {
  return '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
}
