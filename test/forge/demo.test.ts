import { beforeEach, describe, expect, it, vi } from 'vitest';
import { COVER, draftHandover, fake, issue, OWNER, SITE, STRANGER, workItem, type Call } from './fakeForge';

vi.mock('@forge/api', async () => (await import('./fakeForge')).forgeApiMock());
vi.mock('@forge/kvs', async () => (await import('./fakeForge')).forgeKvsMock());

import { MemoryStore } from '../../src/core/store';
import { Repo } from '../../src/core/repo';
import { adfMentions, adfToText } from '../../src/core/adf';
import { isWaitingOnOwner } from '../../src/core/signals';
import { createHandlers } from '../../src/forge/resolvers';
import { DEMO_LABEL, DEMO_PAGE_TITLE } from '../../src/forge/service';

const NOW = new Date('2026-12-20T09:00:00.000Z');
const as = (p: { accountId: string }) => ({ accountId: p.accountId, siteUrl: SITE });
const user = (id: string, name: string, extra: object = {}) => ({ accountId: id, displayName: name, accountType: 'atlassian', active: true, ...extra });
const ARJUN = user('arjun-1', 'Arjun Mehta');
const PRIYA = user('priya-1', 'Priya Shah');
const LEE = user('lee-1', 'Lee Wong');
const NINA = user('nina-1', 'Nina Cole');

function demoEndpoints(opts: { people?: object[] } = {}): { created: string[] } {
  const created: string[] = [];
  fake
    .on('GET', /^\/rest\/api\/3\/myself$/, () => ({ body: user(OWNER.accountId, OWNER.displayName) }))
    .on('GET', /createmeta\/PROJ\/issuetypes$/, () => ({ body: { issueTypes: [{ id: '10001', name: 'Task' }, { id: '10002', name: 'Epic' }] } }))
    .on('GET', /^\/rest\/api\/3\/user\/assignable\/search$/, () => ({
      body: opts.people ?? [
        user(OWNER.accountId, OWNER.displayName),
        { accountId: 'bot-1', displayName: 'Some App', accountType: 'app', active: true },
        { ...user('gone-1', 'Gone Person'), active: false },
        ARJUN,
        PRIYA,
        LEE,
        NINA,
      ],
    }))
    .on('POST', /^\/rest\/api\/3\/issue$/, () => {
      const key = `PROJ-${100 + created.length}`;
      created.push(key);
      return { status: 201, body: { id: String(100 + created.length), key } };
    })
    .on('PUT', /^\/rest\/api\/3\/issue\/[^/]+\/assignee$/, () => ({ status: 204 }))
    .on('POST', /^\/rest\/api\/3\/issue\/[^/]+\/comment$/, () => ({ status: 201, body: { id: 'c1' } }))
    .on('POST', /^\/rest\/api\/3\/issueLink$/, () => ({ status: 201 }))
    .on('POST', /^\/wiki\/api\/v2\/pages$/, () => ({ body: { id: '777', title: DEMO_PAGE_TITLE } }))
    .on('POST', /^\/wiki\/api\/v2\/footer-comments$/, () => ({ body: { id: 'fc1' } }));
  return { created };
}

const setup = () => {
  const repo = new Repo(new MemoryStore(), () => 'newid');
  return { repo, handlers: createHandlers({ repo, clock: () => NOW }) };
};
const only = (pred: (c: Call) => boolean) => fake.calls.filter(pred);

describe('loadDemoData', () => {
  beforeEach(() => fake.reset());

  it('creates 8 issues for the user, each first assigned to a seeded colleague, then to the user', async () => {
    demoEndpoints();
    const { repo, handlers } = setup();
    const out = (await handlers.loadDemoData({ projectKey: 'proj', spaceId: '100' }, as(OWNER))) as any;

    expect(out.created).toHaveLength(9); // 8 issues + the page
    expect(out.colleagues).toEqual(['Arjun Mehta', 'Priya Shah', 'Lee Wong']); // no owner, no app, no inactive account; at most 3
    expect(out.steps.every((s: any) => s.ok)).toBe(true);

    const creates = only((c) => c.method === 'POST' && c.path === '/rest/api/3/issue');
    expect(creates).toHaveLength(8);
    expect(creates.every((c) => c.actor === 'user' && c.body.fields.labels[0] === DEMO_LABEL && c.body.fields.project.key === 'PROJ')).toBe(true);
    // created with the colleague as assignee, so the project's default assignee never owns it
    expect(creates.every((c) => ['arjun-1', 'priya-1', 'lee-1'].includes(c.body.fields.assignee?.accountId))).toBe(true);
    // due dates relative to 2026-12-20: overdue, before leave (+3 days), during a 12-day leave, none
    const due = creates.map((c) => c.body.fields.duedate);
    expect(due).toEqual(['2026-12-16', '2026-12-22', '2026-12-26', '2026-12-29', '2027-01-01', undefined, undefined, '2026-12-25']);
    expect(new Set(creates.map((c) => c.body.fields.priority.name)).size).toBeGreaterThan(2);

    // The previous assignee is a colleague, the final one is the user (assign calls per issue in order).
    for (const key of out.created.slice(0, 8)) {
      const assigns = only((c) => c.path === `/rest/api/3/issue/${key}/assignee`).map((c) => c.body.accountId);
      expect(assigns).toEqual([OWNER.accountId]); // colleague on create, then the user
    }

    // one blocks link between two demo issues
    const links = only((c) => c.path === '/rest/api/3/issueLink');
    expect(links).toHaveLength(1);
    expect(out.created).toContain(links[0].body.outwardIssue.key);
    expect(out.created).toContain(links[0].body.inwardIssue.key);
    // Jira's inverted Blocks link: the blocker (billing migration, 4th issue) goes in inwardIssue.
    expect(links[0].body.inwardIssue.key).toBe(out.created[3]);
    expect(links[0].body.outwardIssue.key).toBe(out.created[4]);

    expect(await repo.getDemo()).toMatchObject({ projectKey: 'PROJ', pageId: '777', issueKeys: out.created.slice(0, 8) });
    expect((await repo.getDemo())!.colleagues).toHaveLength(3);
  });

  it('falls back to the two-step assignment when the project does not allow an assignee on create', async () => {
    demoEndpoints();
    fake.on('POST', /^\/rest\/api\/3\/issue$/, (c) => (c.body.fields.assignee ? { status: 400, body: { errors: { assignee: 'not allowed' } } } : { status: 201, body: { id: '1', key: `PROJ-${100 + fake.calls.filter((x) => x.path === '/rest/api/3/issue' && !x.body.fields.assignee).length}` } }));
    const { handlers } = setup();
    const out = (await handlers.loadDemoData({ projectKey: 'PROJ', spaceId: '100' }, as(OWNER))) as any;
    expect(out.created.filter((k: string) => k.startsWith('PROJ-'))).toHaveLength(8);
    const first = only((c) => c.path === `/rest/api/3/issue/${out.created[0]}/assignee`).map((c) => c.body.accountId);
    expect(first).toHaveLength(2); // colleague, then the user
    expect(first[1]).toBe(OWNER.accountId);
  });

  it('question comments come from the app, name the colleague and mention the user', async () => {
    demoEndpoints();
    const { handlers } = setup();
    await handlers.loadDemoData({ projectKey: 'PROJ', spaceId: '100' }, as(OWNER));
    const comments = only((c) => c.method === 'POST' && /\/issue\/[^/]+\/comment$/.test(c.path));
    expect(comments.length).toBeGreaterThanOrEqual(3);
    for (const c of comments) {
      expect(c.actor).toBe('app');
      const text = adfToText(c.body.body);
      expect(text).toMatch(/^Demo: \(on behalf of (Arjun Mehta|Priya Shah|Lee Wong)\) @Manu Parasuraman /);
      expect(adfMentions(c.body.body)).toEqual([OWNER.accountId]);
    }
    // The comment makes isWaitingOnOwner fire once the app account has commented.
    const probe = issue('PROJ-100', {
      comment: { comments: [{ id: '1', author: { accountId: 'app-1', displayName: 'Baton', accountType: 'app' }, body: comments[0].body.body, created: '2026-12-20T09:01:00.000Z' }] },
    });
    expect(isWaitingOnOwner(probe, OWNER.accountId).waiting).toBe(true);
  });

  it('creates the Confluence page as the user and one open footer comment as the app', async () => {
    demoEndpoints();
    const { handlers } = setup();
    await handlers.loadDemoData({ projectKey: 'PROJ', spaceId: '100' }, as(OWNER));
    const page = only((c) => c.path === '/wiki/api/v2/pages')[0];
    expect(page.actor).toBe('user');
    expect(page.body).toMatchObject({ spaceId: '100', title: 'Demo: Checkout retry design' });
    const fc = only((c) => c.path === '/wiki/api/v2/footer-comments')[0];
    expect(fc.actor).toBe('app');
    expect(fc.body.pageId).toBe('777');
    expect(fc.body.body.value).toMatch(/^<p>Demo: \(on behalf of Arjun Mehta\)/);
  });

  it('reports each failed step and carries on', async () => {
    demoEndpoints();
    fake
      .on('GET', /assignable\/search$/, () => ({ status: 403, body: { errorMessages: ['No permission.'] } }))
      .on('POST', /PROJ-102\/comment$/, () => ({ status: 500, body: {} }))
      .on('POST', /^\/wiki\/api\/v2\/pages$/, () => ({ status: 403, body: { errors: [{ title: 'Forbidden' }] } }));
    const { repo, handlers } = setup();
    const out = (await handlers.loadDemoData({ projectKey: 'PROJ', spaceId: '100' }, as(OWNER))) as any;
    expect(out.created).toHaveLength(8);
    expect(out.colleagues).toEqual([]);
    const failed = out.steps.filter((s: any) => !s.ok).map((s: any) => s.step);
    expect(failed).toEqual(['Find colleagues', 'Question comment', 'Create page']);
    expect(out.steps.find((s: any) => s.step === 'Question comment' && !s.ok).key).toBe('PROJ-102');
    // no colleagues: each issue is simply assigned to the user
    expect(only((c) => c.path === '/rest/api/3/issue/PROJ-100/assignee').map((c) => c.body.accountId)).toEqual([OWNER.accountId]);
    expect((await repo.getDemo())!.pageId).toBeUndefined();
  });

  it('stores who loaded it, refuses a load over someone else\'s set, and checks the space id', async () => {
    demoEndpoints();
    const { repo, handlers } = setup();
    await expect(handlers.loadDemoData({ projectKey: 'PROJ', spaceId: '1 OR 1=1' }, as(OWNER))).rejects.toThrow('That Confluence space is not valid.');
    expect(fake.calls).toHaveLength(0);
    await handlers.loadDemoData({ projectKey: 'PROJ', spaceId: '100' }, as(OWNER));
    expect((await repo.getDemo())!.createdBy).toBe(OWNER.accountId);
    await expect(handlers.loadDemoData({ projectKey: 'PROJ' }, as(COVER))).rejects.toThrow(/Someone else loaded the demo data/);
  });

  it('refuses a second load and stops when nothing can be created', async () => {
    demoEndpoints();
    const { handlers } = setup();
    await handlers.loadDemoData({ projectKey: 'PROJ', spaceId: '100' }, as(OWNER));
    await expect(handlers.loadDemoData({ projectKey: 'PROJ' }, as(OWNER))).rejects.toThrow('Demo data is already loaded');
    fake.reset();
    demoEndpoints();
    fake.on('POST', /^\/rest\/api\/3\/issue$/, () => ({ status: 403, body: { errorMessages: ['Nope.'] } }));
    const fresh = setup();
    await expect(fresh.handlers.loadDemoData({ projectKey: 'PROJ' }, as(OWNER))).rejects.toThrow(/could not create demo issues/);
  });
});

describe('removeDemoData', () => {
  beforeEach(() => fake.reset());

  it('deletes only the stored demo issues and the page, never a label-search hit, and clears the state', async () => {
    const { repo, handlers } = setup();
    await repo.setDemo({ issueKeys: ['PROJ-1', 'PROJ-2', 'PROJ-3'], pageId: '777', projectKey: 'PROJ', createdBy: OWNER.accountId });
    fake
      .on('POST', /^\/rest\/api\/3\/issue\/bulkfetch$/, () => ({
        body: { issues: [issue('PROJ-1', { labels: [DEMO_LABEL] }), issue('PROJ-2', { labels: [DEMO_LABEL] }), issue('PROJ-3', { labels: ['mine'] })] },
      }))
      .on('POST', /^\/rest\/api\/3\/search\/jql$/, () => ({ body: { issues: [issue('PROJ-9', { labels: [DEMO_LABEL] })], isLast: true } }))
      .on('DELETE', /^\/rest\/api\/3\/issue\/[^/]+$/, () => ({ status: 204 }))
      .on('DELETE', /^\/wiki\/api\/v2\/pages\/777$/, () => ({ status: 204 }));
    const out = (await handlers.removeDemoData({}, as(OWNER))) as any;
    expect(out.removed).toBe(3); // 2 demo issues + the page; PROJ-3 has no demo label and stays
    expect(out.remaining).toEqual([]);
    expect(fake.log((c) => c.method === 'DELETE').sort()).toEqual(['user DELETE /rest/api/3/issue/PROJ-1', 'user DELETE /rest/api/3/issue/PROJ-2', 'user DELETE /wiki/api/v2/pages/777']);
    expect(fake.calls.some((c) => c.path === '/rest/api/3/search/jql')).toBe(false);
    expect(await repo.getDemo()).toBeUndefined();
  });

  it('keeps what it could not delete in the state and says so', async () => {
    const { repo, handlers } = setup();
    await repo.setDemo({ issueKeys: ['PROJ-1', 'PROJ-2'], pageId: '777', projectKey: 'PROJ', createdBy: OWNER.accountId });
    fake
      .on('POST', /^\/rest\/api\/3\/issue\/bulkfetch$/, () => ({ body: { issues: [issue('PROJ-1', { labels: [DEMO_LABEL] }), issue('PROJ-2', { labels: [DEMO_LABEL] })] } }))
      .on('DELETE', /issue\/PROJ-1$/, () => ({ status: 204 }))
      .on('DELETE', /issue\/PROJ-2$/, () => ({ status: 403, body: { errorMessages: ['No.'] } }))
      .on('DELETE', /pages\/777$/, () => ({ status: 404 }));
    const out = (await handlers.removeDemoData({}, as(OWNER))) as any;
    expect(out.removed).toBe(1);
    expect(out.remaining).toEqual(['PROJ-2']);
    expect(out.message).toMatch(/could not delete PROJ-2/);
    expect(out.steps.filter((s: any) => !s.ok).map((s: any) => s.step)).toEqual(['Delete issue']);
    const left = (await repo.getDemo())!;
    expect(left.issueKeys).toEqual(['PROJ-2']);
    expect(left.pageId).toBeUndefined();
  });

  it('only the person who loaded the demo can remove it; the app fallback needs the caller as reporter', async () => {
    const { repo, handlers } = setup();
    await repo.setDemo({ issueKeys: ['PROJ-1', 'PROJ-2'], projectKey: 'PROJ', createdBy: OWNER.accountId });
    await expect(handlers.removeDemoData({}, as(COVER))).rejects.toThrow('Only the person who loaded the demo data can remove it.');
    expect(fake.calls).toHaveLength(0);

    const someoneElse = { accountId: 'other-9', displayName: 'Other', accountType: 'atlassian' };
    fake
      .on('POST', /^\/rest\/api\/3\/issue\/bulkfetch$/, () => ({ body: { issues: [issue('PROJ-1', { labels: [DEMO_LABEL] }), issue('PROJ-2', { labels: [DEMO_LABEL], reporter: someoneElse })] } }))
      .on('DELETE', /^\/rest\/api\/3\/issue\/[^/]+$/, (c) => (c.actor === 'app' ? { status: 204 } : { status: 403, body: { errorMessages: ['No.'] } }));
    const out = (await handlers.removeDemoData({}, as(OWNER))) as any;
    expect(fake.log((c) => c.method === 'DELETE' && c.actor === 'app')).toEqual(['app DELETE /rest/api/3/issue/PROJ-1']); // never PROJ-2, reported by someone else
    expect(out.remaining).toEqual(['PROJ-2']);
  });
});

describe('simulateWhileAway', () => {
  beforeEach(() => fake.reset());

  async function activeDemo(over: { status?: 'active' | 'draft'; keys?: string[] } = {}) {
    const { repo, handlers } = setup();
    const h = draftHandover({
      status: over.status ?? 'active',
      passedAt: '2026-12-20T08:00:00.000Z',
      items: [
        workItem({ id: 'issue:PROJ-1', key: 'PROJ-1', title: 'Demo: Fix login timeout on the mobile app', cover: COVER, mode: 'assign' }),
        workItem({ id: 'issue:PROJ-2', key: 'PROJ-2', title: 'Demo: Migrate billing webhooks to v2', cover: COVER, mode: 'assign' }),
        workItem({ id: 'issue:PROJ-3', key: 'PROJ-3', title: 'Demo: Renew the certificate', cover: COVER, mode: 'assign' }),
        workItem({ id: 'issue:REAL-1', key: 'REAL-1', title: 'A real issue', cover: COVER, mode: 'assign' }),
      ],
    });
    await repo.saveHandover(h);
    await repo.setDemo({ issueKeys: over.keys ?? ['PROJ-1', 'PROJ-2', 'PROJ-3'], projectKey: 'PROJ', colleagues: [{ accountId: ARJUN.accountId, displayName: ARJUN.displayName }] });
    const coverAssignee = { accountId: COVER.accountId, displayName: COVER.displayName, accountType: 'atlassian' };
    fake
      .on('POST', /^\/rest\/api\/3\/issue\/bulkfetch$/, () => ({
        body: { issues: ['PROJ-1', 'PROJ-2', 'PROJ-3'].map((k) => issue(k, { labels: [DEMO_LABEL], assignee: coverAssignee })) },
      }))
      .on('POST', /\/comment$/, () => ({ status: 201, body: { id: 'c1' } }))
      .on('GET', /\/transitions$/, () => ({ body: { transitions: [{ id: '11', name: 'In Progress', to: { statusCategory: { key: 'indeterminate' } } }, { id: '31', name: 'Done', to: { name: 'Done', statusCategory: { key: 'done' } } }] } }))
      .on('POST', /\/transitions$/, () => ({ status: 204 }))
      .on('PUT', /\/assignee$/, () => ({ status: 204 }));
    return { repo, handlers };
  }

  it('posts app comments (decision, question, progress), moves one issue to Done and hands one back, on demo issues only', async () => {
    const { handlers } = await activeDemo();
    const out = (await handlers.simulateWhileAway({ id: 'h1' }, as(OWNER))) as any;
    expect(out.failed).toBe(0);
    expect(out.ok).toBe(out.steps.length);
    expect(out.steps.map((s: any) => s.step)).toEqual(['Decision comment', 'Question to you', 'Progress comment', 'Move to Done', 'Reassign back to you']);

    const comments = only((c) => c.method === 'POST' && c.path.endsWith('/comment'));
    expect(comments).toHaveLength(3);
    expect(comments.every((c) => c.actor === 'app' && adfToText(c.body.body).startsWith('Demo: (on behalf of Priya Shah)'))).toBe(true);
    const decision = comments.find((c) => adfToText(c.body.body).includes('Agreed'))!;
    expect(decision.path).toBe('/rest/api/3/issue/PROJ-2/comment'); // the billing webhooks issue
    expect(adfToText(decision.body.body)).toBe("Demo: (on behalf of Priya Shah) Agreed: we'll go with the 3-retry limit.");
    const question = comments.find((c) => adfMentions(c.body.body).includes(OWNER.accountId))!;
    expect(question.path).not.toBe(decision.path);

    const done = only((c) => c.method === 'POST' && c.path.endsWith('/transitions'))[0];
    expect(done.actor).toBe('user');
    expect(done.path).toBe('/rest/api/3/issue/PROJ-2/transitions');
    expect(done.body).toEqual({ transition: { id: '31' } });
    const back = only((c) => c.method === 'PUT' && c.path.endsWith('/assignee'))[0];
    expect(back.actor).toBe('user');
    expect(back.body).toEqual({ accountId: OWNER.accountId });
    expect(back.path).not.toContain('PROJ-2'); // not the one that was just closed
    expect(fake.calls.some((c) => c.path.includes('REAL-1'))).toBe(false);
  });

  it('records every simulated change in the ledger directly (events may be filtered as self or pass echo)', async () => {
    const { repo, handlers } = await activeDemo();
    await handlers.simulateWhileAway({ id: 'h1' }, as(OWNER));
    const ledger = await repo.readLedger('h1');
    expect(ledger.map((e) => `${e.issueKey} ${e.type}`).sort()).toEqual(
      ['PROJ-1 commented', 'PROJ-2 commented', 'PROJ-2 resolved', 'PROJ-3 assignee_changed', 'PROJ-3 commented'].sort(),
    );
    expect(ledger.find((e) => e.type === 'assignee_changed')).toMatchObject({ toId: OWNER.accountId, actor: { accountId: 'demo:cover-1', displayName: 'Priya Shah (demo)' } });
    expect(ledger.find((e) => e.type === 'resolved')?.actor).toEqual({ accountId: 'demo:cover-1', displayName: 'Priya Shah (demo)' });
    expect(ledger.find((e) => e.issueKey === 'PROJ-1')?.mentionsOwner).toBe(true);
    expect(ledger.find((e) => e.type === 'commented' && e.issueKey === 'PROJ-2')?.excerpt).toContain('Agreed');
  });

  it('reports a step that fails and still does the rest', async () => {
    const { handlers } = await activeDemo();
    fake.on('GET', /\/transitions$/, () => ({ body: { transitions: [{ id: '11', name: 'In Progress', to: { statusCategory: { key: 'indeterminate' } } }] } }));
    const out = (await handlers.simulateWhileAway({ id: 'h1' }, as(OWNER))) as any;
    expect(out.failed).toBe(1);
    expect(out.steps.find((s: any) => !s.ok)).toMatchObject({ step: 'Move to Done' });
    expect(out.steps.find((s: any) => s.step === 'Reassign back to you').ok).toBe(true);
    expect(out.message).toMatch(/^Simulated 4 of 5 changes\. What did not work is listed below/);
  });

  it('with no cover, skips the hand-back (not a failure) and the message says so', async () => {
    const { repo, handlers } = await activeDemo();
    const h = (await repo.getHandover('h1'))!;
    await repo.saveHandover({ ...h, items: h.items.map((i) => ({ ...i, cover: undefined, mode: 'none' as const })) });
    const out = (await handlers.simulateWhileAway({ id: 'h1' }, as(OWNER))) as any;
    expect(out.failed).toBe(0);
    expect(out.ok).toBe(3);
    expect(out.steps.find((s: any) => s.step === 'Reassign back to you')).toMatchObject({ ok: false, skipped: true });
    expect(out.message).toBe('Simulated 3 changes. (Hand-back skipped: nothing was assigned to a cover.)');
    expect(out.message).not.toMatch(/steps/i);
    expect(only((c) => c.method === 'PUT' && c.path.endsWith('/assignee'))).toHaveLength(0);
  });

  it('is owner-only, active-only and demo-only', async () => {
    const { handlers } = await activeDemo();
    await expect(handlers.simulateWhileAway({ id: 'h1' }, as(STRANGER))).rejects.toThrow(/Only the person/);
    await expect(handlers.simulateWhileAway({ id: 'h1' }, as(COVER))).rejects.toThrow(/Only the person/);
    expect(fake.calls.filter((c) => c.method !== 'GET' && c.path !== '/rest/api/3/issue/bulkfetch')).toHaveLength(0);

    fake.reset();
    const draft = await activeDemo({ status: 'draft' });
    await expect(draft.handlers.simulateWhileAway({ id: 'h1' }, as(OWNER))).rejects.toThrow(/Pass the handover first/);

    fake.reset();
    const none = await activeDemo({ keys: [] });
    await expect(none.handlers.simulateWhileAway({ id: 'h1' }, as(OWNER))).rejects.toThrow(/None of the handed-over issues are Baton demo issues/);
    expect(fake.calls.filter((c) => c.method !== 'GET')).toHaveLength(0);
  });

  it('skips demo issues the caller cannot read (missing from the fresh read)', async () => {
    const { handlers } = await activeDemo();
    fake.on('POST', /^\/rest\/api\/3\/issue\/bulkfetch$/, () => ({ body: { issues: [issue('PROJ-1', { labels: [DEMO_LABEL] })] } }));
    await handlers.simulateWhileAway({ id: 'h1' }, as(OWNER));
    expect(fake.calls.filter((c) => c.method !== 'GET' && c.path !== '/rest/api/3/issue/bulkfetch').every((c) => c.path.includes('PROJ-1'))).toBe(true);
  });

  it('skips issues that are already done and refuses when none is left', async () => {
    const { handlers } = await activeDemo();
    fake.on('POST', /^\/rest\/api\/3\/issue\/bulkfetch$/, () => ({
      body: { issues: ['PROJ-1', 'PROJ-2', 'PROJ-3'].map((k) => issue(k, { labels: [DEMO_LABEL], status: { name: 'Done', statusCategory: { key: 'done' } } })) },
    }));
    await expect(handlers.simulateWhileAway({ id: 'h1' }, as(OWNER))).rejects.toThrow(/already done/);
  });
});
