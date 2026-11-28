import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authError, fake, issue, OWNER, COVER, SITE } from './fakeForge';

vi.mock('@forge/api', async () => (await import('./fakeForge')).forgeApiMock());
vi.mock('@forge/kvs', async () => (await import('./fakeForge')).forgeKvsMock());

import { gatherWork, JQL } from '../../src/forge/gather';

const req = { owner: OWNER, start: '2026-12-23', end: '2027-01-04', today: '2026-12-15', now: '2026-12-15T09:00:00.000Z', siteUrl: SITE, defaultCover: COVER };

function jqlRoutes(map: Record<string, () => { status?: number; body?: unknown }>) {
  fake.on('POST', /^\/rest\/api\/3\/search\/jql$/, (c) => {
    const jql = c.body.jql as string;
    for (const [needle, fn] of Object.entries(map)) if (jql.includes(needle)) return fn();
    return { body: { issues: [], isLast: true } };
  });
}

describe('gatherWork', () => {
  beforeEach(() => fake.reset());

  it('turns a JSM and a Confluence failure into plain SourceStatus without failing the gather', async () => {
    jqlRoutes({
      'assignee = currentUser() AND statusCategory': () => ({ body: { issues: [issue('PROJ-1', { duedate: '2026-12-27' })], isLast: true } }),
      'approval = myPending()': () => ({ status: 400, body: { errorMessages: ["Field 'approval' does not exist or you do not have permission to view it."] } }),
    });
    fake.on('GET', /^\/wiki\/rest\/api\/search$/, () => ({ status: 403, body: { message: 'The app is not installed on this instance' } }));
    fake.on('GET', /^\/wiki\/api\/v2\/tasks$/, () => ({ status: 403, body: { message: 'The app is not installed on this instance' } }));

    const out = await gatherWork(req);

    expect(out.items.map((i) => i.id)).toContain('issue:PROJ-1');
    const by = Object.fromEntries(out.sourceStatus.map((s) => [s.source, s]));
    expect(by.jira_assigned).toMatchObject({ ok: true, count: 1 });
    expect(by.jira_waiting).toMatchObject({ ok: true, count: 0 });
    expect(by.jsm_approval.ok).toBe(false);
    expect(by.jsm_approval.error).toBe('Jira Service Management is not on this site, so there are no approvals to check.');
    expect(by.confluence_page.ok).toBe(false);
    expect(by.confluence_page.error).toMatch(/^Confluence is not reachable from Baton on this site/);
    expect(by.confluence_task.ok).toBe(false);
    expect(out.sourceStatus).toHaveLength(6);
  });

  it('sends the documented JQL with fields and expand=changelog, and reports a failed Jira source with its status', async () => {
    jqlRoutes({ 'watcher = currentUser()': () => ({ status: 500, body: { errorMessages: ['Internal error'] } }) });
    fake.on('GET', /^\/wiki\/rest\/api\/search$/, () => ({ body: { results: [] } }));
    fake.on('GET', /^\/wiki\/api\/v2\/tasks$/, () => ({ body: { results: [] } }));

    const out = await gatherWork(req);
    const searches = fake.calls.filter((c) => c.path === '/rest/api/3/search/jql');
    expect(searches.map((c) => c.body.jql)).toEqual(expect.arrayContaining([JQL.assigned, JQL.waiting, JQL.approvals, JQL.due('2026-12-23', '2027-01-04')]));
    for (const c of searches) {
      expect(c.actor).toBe('user');
      expect(c.body.expand).toBe('changelog');
      expect(c.body.fields).toEqual(expect.arrayContaining(['summary', 'status', 'comment', 'issuelinks']));
    }
    const waiting = out.sourceStatus.find((s) => s.source === 'jira_waiting')!;
    expect(waiting.ok).toBe(false);
    expect(waiting.error).toContain('HTTP 500');
    expect(out.sourceStatus.find((s) => s.source === 'confluence_page')).toMatchObject({ ok: true, count: 0 });
  });

  it('follows nextPageToken for long searches', async () => {
    let page = 0;
    jqlRoutes({
      'assignee = currentUser() AND statusCategory': () => {
        page++;
        return page === 1
          ? { body: { issues: [issue('PROJ-1')], nextPageToken: 'tok2', isLast: false } }
          : { body: { issues: [issue('PROJ-2')], isLast: true } };
      },
    });
    fake.on('GET', /^\/wiki\/rest\/api\/search$/, () => ({ body: { results: [] } }));
    fake.on('GET', /^\/wiki\/api\/v2\/tasks$/, () => ({ body: { results: [] } }));
    const out = await gatherWork(req);
    expect(out.input.assigned.map((i) => i.key)).toEqual(['PROJ-1', 'PROJ-2']);
    const assignedCalls = fake.calls.filter((c) => c.body?.jql === JQL.assigned);
    expect(assignedCalls[1].body.nextPageToken).toBe('tok2');
  });

  it('rethrows a missing-consent error so the platform can ask the user', async () => {
    fake.on('POST', /^\/rest\/api\/3\/search\/jql$/, () => {
      throw authError();
    });
    fake.on('GET', /^\/wiki\/rest\/api\/search$/, () => ({ body: { results: [] } }));
    fake.on('GET', /^\/wiki\/api\/v2\/tasks$/, () => ({ body: { results: [] } }));
    await expect(gatherWork(req)).rejects.toMatchObject({ name: 'NEEDS_AUTHENTICATION_ERR' });
  });

  it('normalizes Confluence pages: open comments, editors, tasks, names from Jira', async () => {
    jqlRoutes({});
    fake.on('GET', /^\/wiki\/rest\/api\/search$/, () => ({
      body: { results: [{ content: { id: '55', type: 'page', title: 'Runbook', space: { key: 'ENG' }, _links: { webui: '/spaces/ENG/pages/55' } } }] },
    }));
    fake.on('GET', /^\/wiki\/api\/v2\/tasks$/, () => ({ body: { results: [{ id: 't1', pageId: '55', body: { storage: { value: '<p>Update the rota</p>' } }, assignedTo: OWNER.accountId }] } }));
    fake.on('GET', /^\/wiki\/api\/v2\/pages\/55$/, () => ({
      body: { id: '55', title: 'Runbook', ownerId: OWNER.accountId, authorId: OWNER.accountId, version: { number: 4, authorId: 'lee-1', createdAt: '2026-12-12T10:00:00.000Z' }, _links: { webui: '/spaces/ENG/pages/55' } },
    }));
    fake.on('GET', /^\/wiki\/api\/v2\/pages\/55\/versions$/, () => ({ body: { results: [{ number: 4, authorId: 'lee-1', createdAt: '2026-12-12T10:00:00.000Z' }] } }));
    fake.on('GET', /^\/wiki\/api\/v2\/pages\/55\/footer-comments$/, () => ({
      body: { results: [{ id: 'f1', version: { authorId: 'lee-1', createdAt: '2026-12-13T10:00:00.000Z' }, body: { storage: { value: '<p>Who is on call?</p>' } } }] },
    }));
    fake.on('GET', /^\/wiki\/api\/v2\/pages\/55\/inline-comments$/, () => ({ body: { results: [] } }));
    fake.on('GET', /^\/rest\/api\/3\/user\/bulk$/, () => ({ body: { values: [{ accountId: 'lee-1', displayName: 'Lee Chen', accountType: 'atlassian' }] } }));

    const out = await gatherWork(req);
    expect(out.input.pages).toHaveLength(1);
    const pg = out.input.pages[0];
    expect(pg).toMatchObject({ id: '55', spaceKey: 'ENG', url: `${SITE}/wiki/spaces/ENG/pages/55`, openFooterComments: 1, openInlineComments: 0 });
    expect(pg.lastEditedBy?.displayName).toBe('Lee Chen');
    expect(pg.recentEditors?.[0].person.displayName).toBe('Lee Chen');
    expect(pg.tasks?.[0]).toMatchObject({ id: 't1', text: 'Update the rota' });
    expect(fake.calls.find((c) => c.path === '/wiki/api/v2/pages/55/inline-comments')!.query.getAll('resolution-status')).toEqual(['open', 'reopened']);
    expect(out.sourceStatus.find((s) => s.source === 'confluence_task')).toMatchObject({ ok: true, count: 1 });
  });
});
