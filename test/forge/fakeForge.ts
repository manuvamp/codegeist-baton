// Test double for @forge/api and @forge/kvs. Tests register REST handlers and inspect calls.
// Use in a test file:
//   vi.mock('@forge/api', async () => (await import('./fakeForge')).forgeApiMock());
//   vi.mock('@forge/kvs', async () => (await import('./fakeForge')).forgeKvsMock());
import type { Handover, LedgerEntry, Person, WorkItem } from '../../src/core/types';
import type { JiraIssue } from '../../src/core/raw';

export interface Call {
  actor: 'user' | 'app';
  product: 'jira' | 'confluence';
  method: string;
  path: string; // without query
  query: URLSearchParams;
  body: any;
}

type Reply = { status?: number; body?: unknown } | undefined;
type Handler = (call: Call) => Reply | Promise<Reply>;

class FakeServer {
  calls: Call[] = [];
  private routes: { method: string; re: RegExp; product?: string; fn: Handler }[] = [];

  reset(): void {
    this.calls = [];
    this.routes = [];
  }

  /** Later registrations win. */
  on(method: string, re: RegExp, fn: Handler, product?: 'jira' | 'confluence'): this {
    this.routes.unshift({ method, re, fn, product });
    return this;
  }

  async handle(actor: 'user' | 'app', product: 'jira' | 'confluence', r: { value: string }, init?: { method?: string; body?: string }) {
    const [path, qs = ''] = r.value.split('?');
    let body: any = undefined;
    if (init?.body) {
      try {
        body = JSON.parse(init.body);
      } catch {
        body = init.body;
      }
    }
    const call: Call = { actor, product, method: init?.method ?? 'GET', path, query: new URLSearchParams(qs), body };
    this.calls.push(call);
    const route = this.routes.find((x) => x.method === call.method && x.re.test(path) && (!x.product || x.product === product));
    const reply = route ? await route.fn(call) : { status: 404, body: { errorMessages: [`No fake for ${call.method} ${path}`] } };
    const status = reply?.status ?? 200;
    const text = reply?.body === undefined ? '' : typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body);
    return { ok: status >= 200 && status < 300, status, statusText: String(status), text: async () => text, json: async () => JSON.parse(text) };
  }

  /** Calls in order as "ACTOR METHOD path". */
  log(filter?: (c: Call) => boolean): string[] {
    return this.calls.filter(filter ?? (() => true)).map((c) => `${c.actor} ${c.method} ${c.path}`);
  }
}

export const fake = new FakeServer();

export function authError(): Error {
  const e = new Error('Authentication Required') as Error & { status: number };
  e.name = 'NEEDS_AUTHENTICATION_ERR';
  e.status = 401;
  return e;
}

export function forgeApiMock() {
  const route = (strings: TemplateStringsArray, ...vals: unknown[]) => ({
    value: strings.reduce((acc, s, i) => acc + s + (i < vals.length ? (vals[i] instanceof URLSearchParams ? String(vals[i]) : encodeURIComponent(String(vals[i]))) : ''), ''),
  });
  const make = (actor: 'user' | 'app') => ({
    requestJira: (r: { value: string }, init?: any) => fake.handle(actor, 'jira', r, init),
    requestConfluence: (r: { value: string }, init?: any) => fake.handle(actor, 'confluence', r, init),
  });
  const api = { asUser: () => make('user'), asApp: () => make('app') };
  return { default: api, asUser: api.asUser, asApp: api.asApp, route };
}

export const kvsData = new Map<string, unknown>();
/** Pages of at most `limit` results; the cursor is the next offset. Mirrors kvs.query().where('key', beginsWith).limit().cursor().getMany(). */
class FakeQuery {
  private prefix = '';
  private max = 10;
  private from = 0;
  where(_prop: 'key', cond: { condition: string; value: string }) {
    this.prefix = cond.value;
    return this;
  }
  limit(n: number) {
    this.max = n;
    return this;
  }
  cursor(c: string) {
    this.from = Number(c);
    return this;
  }
  async getMany<T>() {
    const keys = [...kvsData.keys()].filter((k) => k.startsWith(this.prefix)).sort();
    const page = keys.slice(this.from, this.from + this.max);
    const next = this.from + this.max;
    return { results: page.map((key) => ({ key, value: structuredClone(kvsData.get(key)) as T })), nextCursor: next < keys.length ? String(next) : undefined };
  }
}
export function forgeKvsMock() {
  const kvs = {
    get: async (k: string) => (kvsData.has(k) ? structuredClone(kvsData.get(k)) : undefined),
    set: async (k: string, v: unknown) => void kvsData.set(k, structuredClone(v)),
    delete: async (k: string) => void kvsData.delete(k),
    query: () => new FakeQuery(),
  };
  return { kvs, default: kvs, WhereConditions: { beginsWith: (value: string) => ({ condition: 'BEGINS_WITH', value }) } };
}

// ------------------------------------------------------------------ fixtures

export const SITE = 'https://example.atlassian.net';
export const OWNER: Person = { accountId: 'owner-1', displayName: 'Manu Parasuraman' };
export const COVER: Person = { accountId: 'cover-1', displayName: 'Priya Shah' };
export const STRANGER: Person = { accountId: 'stranger-1', displayName: 'Sam Lee' };

export function issue(key: string, over: Partial<JiraIssue['fields']> = {}): JiraIssue {
  return {
    id: key.replace(/\D/g, ''),
    key,
    fields: {
      summary: `Summary of ${key}`,
      status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
      priority: { name: 'High' },
      duedate: null,
      assignee: { accountId: OWNER.accountId, displayName: OWNER.displayName, accountType: 'atlassian', active: true },
      reporter: { accountId: OWNER.accountId, displayName: OWNER.displayName, accountType: 'atlassian', active: true },
      issuelinks: [],
      comment: { comments: [] },
      updated: '2026-12-10T10:00:00.000Z',
      created: '2026-11-01T10:00:00.000Z',
      project: { key: key.split('-')[0] },
      issuetype: { name: 'Task' },
      labels: [],
      ...over,
    },
    changelog: { histories: [] },
  };
}

export function workItem(over: Partial<WorkItem> & { id: string }): WorkItem {
  return {
    kind: 'issue',
    sources: ['jira_assigned'],
    title: 'Item',
    url: SITE,
    facts: {},
    signals: [],
    risk: { score: 30, level: 'medium' },
    candidates: [],
    mode: 'assign',
    include: true,
    stateOfPlay: { stands: 'In progress.', waitingOn: 'Nothing is blocking it.', next: 'Ask Priya.', source: 'template', updatedAt: '2026-12-01T00:00:00.000Z' },
    ...over,
  };
}

export function draftHandover(over: Partial<Handover> = {}): Handover {
  return {
    id: 'h1',
    owner: OWNER,
    reason: 'leave',
    start: '2026-12-23',
    end: '2027-01-04',
    defaultCover: COVER,
    spaceId: '100',
    status: 'draft',
    createdAt: '2026-12-15T09:00:00.000Z',
    items: [
      workItem({ id: 'issue:PROJ-1', key: 'PROJ-1', title: 'Fix login', cover: COVER, mode: 'assign' }),
      workItem({ id: 'issue:PROJ-2', key: 'PROJ-2', title: 'Watch this', cover: COVER, mode: 'watch' }),
      workItem({ id: 'page:55', kind: 'page', pageId: '55', title: 'Runbook', cover: COVER, mode: 'comment', sources: ['confluence_page'] }),
    ],
    sourceStatus: [],
    ...over,
  };
}

export function ledgerEntry(over: Partial<LedgerEntry> = {}): LedgerEntry {
  return { handoverId: 'h1', issueKey: 'PROJ-1', type: 'commented', at: '2026-12-26T10:00:00.000Z', actor: COVER, excerpt: 'Done the first half.', ...over };
}

/** Happy-path REST fakes for a pass. */
export function fakePassEndpoints(): void {
  fake
    .on('POST', /^\/wiki\/api\/v2\/pages$/, () => ({ body: { id: '900', title: 'Handover: Manu Parasuraman, Dec 23 to Jan 4', _links: { webui: '/spaces/T/pages/900' } } }))
    .on('POST', /^\/rest\/api\/3\/issue\/[^/]+\/comment$/, () => ({ status: 201, body: { id: 'c1' } }))
    .on('PUT', /^\/rest\/api\/3\/issue\/[^/]+\/assignee$/, () => ({ status: 204 }))
    .on('POST', /^\/rest\/api\/3\/issue\/[^/]+\/watchers$/, () => ({ status: 204 }))
    .on('PUT', /^\/rest\/api\/3\/issue\/[^/]+\/properties\/baton\.handover$/, () => ({ status: 200 }))
    .on('POST', /^\/wiki\/api\/v2\/footer-comments$/, () => ({ body: { id: 'fc1' } }));
}
