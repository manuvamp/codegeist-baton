// Test helpers and fixture loader for the gathering tests. Not a test file itself.
import type { GatherContext } from '../../../src/core/signals';
import type { GatherInput } from '../../../src/core/build';
import type { AdfNode, JiraChangeItem, JiraComment, JiraHistory, JiraIssue, JiraUser, RawPage } from '../../../src/core/raw';
import type { Person } from '../../../src/core/types';
import issuesJson from './issues.json';
import listsJson from './lists.json';
import pagesJson from './pages.json';
import peopleJson from './people.json';

export const people = peopleJson as unknown as Record<'manu' | 'priya' | 'arjun' | 'lee' | 'bot' | 'sam', JiraUser>;
export const { manu, priya, arjun, lee, bot, sam } = people;

export const person = (u: JiraUser): Person => ({ accountId: u.accountId, displayName: u.displayName });

/** Dec 16 2026 today, away Dec 23 to Jan 4 2027, default cover Lee Wong. */
export const ctx: GatherContext = {
  owner: { accountId: manu.accountId, displayName: manu.displayName, avatarUrl: manu.avatarUrls?.['48x48'] },
  start: '2026-12-23',
  end: '2027-01-04',
  today: '2026-12-16',
  now: '2026-12-16T09:00:00.000Z',
  siteUrl: 'https://acme.atlassian.net',
  defaultCover: person(lee),
};

export const noDefault: GatherContext = { ...ctx, defaultCover: undefined };
export const leaving: GatherContext = { ...ctx, end: undefined };

export const adf = (...parts: (string | JiraUser)[]): AdfNode => ({
  type: 'doc',
  content: [
    {
      type: 'paragraph',
      content: parts.map((p) =>
        typeof p === 'string'
          ? { type: 'text', text: p }
          : { type: 'mention', attrs: { id: p.accountId, text: '@' + p.displayName } },
      ),
    },
  ],
});

let counter = 0;
export const comment = (author: JiraUser, created: string, body: AdfNode | string): JiraComment => ({
  id: String(++counter),
  author,
  created,
  body: typeof body === 'string' ? adf(body) : body,
});

export const change = (field: string, fromString: string | null, toStr: string | null, from?: string): JiraChangeItem =>
  ({ field, from: from ?? null, fromString, to: null, toString: toStr }) as JiraChangeItem;

export const history = (author: JiraUser, created: string, ...items: JiraChangeItem[]): JiraHistory => ({
  id: String(++counter),
  author,
  created,
  items,
});

type Fields = Partial<JiraIssue['fields']>;

/** A plain issue assigned to Manu, reported by Lee, To Do, Medium, updated yesterday. Override what a test needs. */
export function issue(key: string, fields: Fields = {}, comments: JiraComment[] = [], histories: JiraHistory[] = []): JiraIssue {
  return {
    id: key.replace(/\D/g, ''),
    key,
    fields: {
      summary: `Summary of ${key}`,
      status: { name: 'To Do', statusCategory: { key: 'new' } },
      priority: { name: 'Medium' },
      assignee: manu,
      reporter: lee,
      updated: '2026-12-15T09:00:00.000Z',
      project: { key: key.split('-')[0] },
      ...fields,
      comment: { comments, total: comments.length },
    },
    changelog: { histories },
  };
}

export function page(id: string, extra: Partial<RawPage> = {}): RawPage {
  return {
    id,
    title: `Page ${id}`,
    spaceKey: 'ENG',
    url: `https://acme.atlassian.net/wiki/spaces/ENG/pages/${id}`,
    ownerId: manu.accountId,
    openFooterComments: 0,
    openInlineComments: 0,
    ...extra,
  };
}

export const empty: GatherInput = { assigned: [], waiting: [], due: [], approvals: [], pages: [] };

// ---------------------------------------------------------------- the Acme fixture

export const acmeIssues = issuesJson as unknown as JiraIssue[];
export const acmePages = pagesJson as unknown as RawPage[];
const byKey = new Map(acmeIssues.map((i) => [i.key, i]));
const pick = (keys: string[]): JiraIssue[] => keys.map((k) => byKey.get(k) as JiraIssue);

export const acmeInput: GatherInput = {
  assigned: pick(listsJson.assigned),
  waiting: pick(listsJson.waiting),
  due: pick(listsJson.due),
  approvals: pick(listsJson.approvals),
  pages: acmePages,
};
