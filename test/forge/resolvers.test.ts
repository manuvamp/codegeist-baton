import { beforeEach, describe, expect, it, vi } from 'vitest';
import { COVER, draftHandover, fake, fakePassEndpoints, issue, ledgerEntry, OWNER, SITE, STRANGER, authError } from './fakeForge';

vi.mock('@forge/api', async () => (await import('./fakeForge')).forgeApiMock());
vi.mock('@forge/kvs', async () => (await import('./fakeForge')).forgeKvsMock());

import { MemoryStore } from '../../src/core/store';
import { Repo } from '../../src/core/repo';
import { createHandlers } from '../../src/forge/resolvers';
import { siteUrlFor } from '../../src/forge/service';
import { failedSteps } from '../../src/core/results';
import type { Handover } from '../../src/core/types';

const NOW = new Date('2026-12-20T09:00:00.000Z');
const as = (p: { accountId: string }) => ({ accountId: p.accountId, siteUrl: SITE });

async function setup(h: Handover = draftHandover()) {
  const repo = new Repo(new MemoryStore(), () => 'newid');
  await repo.saveHandover(h);
  await repo.setOwnerIndex(OWNER.accountId, { draftId: h.status === 'draft' ? h.id : undefined, activeId: h.status === 'active' ? h.id : undefined, history: [] });
  const handlers = createHandlers({ repo, clock: () => NOW });
  return { repo, handlers };
}

describe('pass', () => {
  beforeEach(() => {
    fake.reset();
    fakePassEndpoints();
  });

  it('acts only on included items: a left-out issue and a left-out page get no write at all', async () => {
    const base = draftHandover();
    const { handlers } = await setup({ ...base, items: base.items.map((i) => (i.id === 'issue:PROJ-2' || i.id === 'page:55' ? { ...i, include: false } : i)) });
    await handlers.pass({ id: 'h1' }, as(OWNER));
    const writes = fake.log((c) => c.method !== 'GET');
    expect(writes.some((w) => w.includes('PROJ-2'))).toBe(false);
    expect(writes).not.toContain('user POST /wiki/api/v2/footer-comments');
    expect(writes.some((w) => w.includes('PROJ-1'))).toBe(true);
  });

  it('runs in the documented order: page, then per issue comment/assign/watch/property, then page comments', async () => {
    const { repo, handlers } = await setup();
    const h = (await handlers.pass({ id: 'h1' }, as(OWNER))) as Handover;

    const writes = fake.log((c) => c.method !== 'GET');
    expect(writes[0]).toBe('user POST /wiki/api/v2/pages');
    const p1 = writes.filter((w) => w.includes('PROJ-1'));
    expect(p1).toEqual([
      'user POST /rest/api/3/issue/PROJ-1/comment',
      'user PUT /rest/api/3/issue/PROJ-1/assignee',
      'user POST /rest/api/3/issue/PROJ-1/watchers',
      'user PUT /rest/api/3/issue/PROJ-1/properties/baton.handover',
    ]);
    const p2 = writes.filter((w) => w.includes('PROJ-2'));
    expect(p2).toEqual(['user POST /rest/api/3/issue/PROJ-2/comment', 'user POST /rest/api/3/issue/PROJ-2/watchers', 'user PUT /rest/api/3/issue/PROJ-2/properties/baton.handover']);
    expect(writes[writes.length - 1]).toBe('user POST /wiki/api/v2/footer-comments');
    expect(fake.calls.every((c) => c.actor === 'user')).toBe(true);

    // assign: cover is assignee, owner becomes watcher; watch: cover becomes watcher
    expect(fake.calls.find((c) => c.path.endsWith('PROJ-1/assignee'))!.body).toEqual({ accountId: COVER.accountId });
    expect(fake.calls.find((c) => c.path.endsWith('PROJ-1/watchers'))!.body).toBe(OWNER.accountId);
    expect(fake.calls.find((c) => c.path.endsWith('PROJ-2/watchers'))!.body).toBe(COVER.accountId);

    expect(h.status).toBe('active');
    expect(h.passedAt).toBe(NOW.toISOString());
    expect(h.page).toMatchObject({ id: '900', url: `${SITE}/wiki/spaces/T/pages/900` });
    expect(h.results!.every((r) => r.ok)).toBe(true);
    expect(h.results!.length).toBe(9); // page + 4 (PROJ-1) + 3 (PROJ-2) + 1 page comment
    expect((await repo.handoverForIssue('PROJ-1'))?.id).toBe('h1');
    expect((await repo.listCovering(COVER.accountId)).map((x) => x.id)).toEqual(['h1']);
    const idx = await repo.getOwnerIndex(OWNER.accountId);
    expect(idx.activeId).toBe('h1');
    expect(idx.draftId).toBeUndefined();
  });

  it('records a partial failure honestly and a retry only redoes what failed', async () => {
    const { handlers } = await setup();
    fake.on('PUT', /PROJ-1\/assignee$/, () => ({ status: 403, body: { errorMessages: ['You do not have permission to assign issues.'] } }));
    const h = (await handlers.pass({ id: 'h1' }, as(OWNER))) as Handover;

    expect(h.status).toBe('active');
    const assign = h.results!.find((r) => r.itemId === 'issue:PROJ-1' && r.action === 'assign')!;
    expect(assign.ok).toBe(false);
    expect(assign.error).toBe('Assigning PROJ-1 failed (HTTP 403): You do not have permission to assign issues.');
    expect(h.results!.find((r) => r.itemId === 'issue:PROJ-1' && r.action === 'watch')).toBeUndefined(); // owner watch only after a successful assign
    expect(h.results!.find((r) => r.itemId === 'issue:PROJ-1' && r.action === 'property')!.ok).toBe(true);

    fake.reset();
    fakePassEndpoints();
    const again = (await handlers.retryFailed({ id: 'h1' }, as(OWNER))) as Handover;
    expect(fake.log((c) => c.method !== 'GET' && !c.path.endsWith('/bulkfetch'))).toEqual(['user PUT /rest/api/3/issue/PROJ-1/assignee', 'user POST /rest/api/3/issue/PROJ-1/watchers']);
    expect(again.results!.every((r) => r.ok)).toBe(true);

    // A third run changes nothing at all.
    fake.reset();
    fakePassEndpoints();
    await handlers.retryFailed({ id: 'h1' }, as(OWNER));
    expect(fake.calls).toHaveLength(0);
  });

  it('keeps progress when consent is missing mid-pass and rethrows for the consent screen', async () => {
    const { repo, handlers } = await setup();
    fake.on('PUT', /assignee$/, () => {
      throw authError();
    });
    await expect(handlers.pass({ id: 'h1' }, as(OWNER))).rejects.toMatchObject({ name: 'NEEDS_AUTHENTICATION_ERR' });
    const saved = (await repo.getHandover('h1'))!;
    expect(saved.status).toBe('draft');
    expect(saved.page?.id).toBe('900');
    expect(saved.results!.find((r) => r.action === 'page')!.ok).toBe(true);
  });
});

describe('authorization', () => {
  beforeEach(() => {
    fake.reset();
    fakePassEndpoints();
  });

  it('another user cannot pass, edit, recap or take back someone else\'s handover', async () => {
    const { handlers } = await setup();
    await expect(handlers.pass({ id: 'h1' }, as(STRANGER))).rejects.toThrow('Only the person who handed this work over can do that.');
    await expect(handlers.updateItems({ id: 'h1', items: [{ id: 'issue:PROJ-1', include: false }] }, as(COVER))).rejects.toThrow(/Only the person/);
    await handlers.pass({ id: 'h1' }, as(OWNER));
    await expect(handlers.recap({ id: 'h1' }, as(STRANGER))).rejects.toThrow(/Only the person/);
    await expect(handlers.recap({ id: 'h1' }, as(COVER))).rejects.toThrow(/Only the person/);
    await expect(handlers.takeBack({ id: 'h1' }, as(COVER))).rejects.toThrow(/Only the person/);
    await expect(handlers.getHandover({ id: 'h1' }, as(STRANGER))).rejects.toThrow('This handover belongs to someone else.');
    expect(((await handlers.getHandover({ id: 'h1' }, as(COVER))) as Handover).id).toBe('h1');
  });

  it('rejects malformed ids before touching storage', async () => {
    const { handlers } = await setup();
    await expect(handlers.getHandover({ id: '../etc' }, as(OWNER))).rejects.toThrow('That handover id is not valid.');
  });

  it('a cover can read the issue brief; a stranger only when Jira shows them the issue', async () => {
    const { repo, handlers } = await setup();
    await handlers.pass({ id: 'h1' }, as(OWNER));
    await repo.appendLedger('h1', [ledgerEntry(), ledgerEntry({ issueKey: 'PROJ-2' })]);

    fake.reset();
    const brief = (await handlers.issueBrief({ issueKey: 'PROJ-1' }, as(COVER))) as any;
    expect(brief.item.key).toBe('PROJ-1');
    expect(brief.handover).toMatchObject({ id: 'h1', owner: OWNER, status: 'active' });
    expect(brief.ledger).toHaveLength(1);
    expect(fake.calls).toHaveLength(0); // covers need no permission probe

    fake.on('POST', /^\/rest\/api\/3\/issue\/bulkfetch$/, () => ({ body: { issues: [], issueErrors: [] } }));
    expect(await handlers.issueBrief({ issueKey: 'PROJ-1' }, as(STRANGER))).toBeNull();
    fake.on('POST', /^\/rest\/api\/3\/issue\/bulkfetch$/, () => ({ body: { issues: [issue('PROJ-1')] } }));
    expect(((await handlers.issueBrief({ issueKey: 'PROJ-1' }, as(STRANGER))) as any).item.key).toBe('PROJ-1');
    expect(fake.calls.filter((c) => c.path === '/rest/api/3/issue/bulkfetch').every((c) => c.actor === 'user')).toBe(true);

    expect(await handlers.issueBrief({ issueKey: 'OTHER-9' }, as(COVER))).toBeNull();
  });
});

describe('recap and take back', () => {
  beforeEach(() => {
    fake.reset();
    fakePassEndpoints();
  });

  it('recap reads fresh issues as the owner and builds the recap', async () => {
    const { handlers } = await setup();
    await handlers.pass({ id: 'h1' }, as(OWNER));
    fake.on('POST', /^\/rest\/api\/3\/issue\/bulkfetch$/, () => ({
      body: { issues: [issue('PROJ-1', { status: { name: 'Done', statusCategory: { key: 'done' } } }), issue('PROJ-2')] },
    }));
    fake.on('POST', /^\/rest\/api\/3\/search\/jql$/, () => ({ body: { issues: [], isLast: true } }));
    const recap = (await handlers.recap({ id: 'h1' }, as(OWNER))) as any;
    expect(recap.handoverId).toBe('h1');
    expect(typeof recap.headline).toBe('string');
    const bulk = fake.calls.find((c) => c.path === '/rest/api/3/issue/bulkfetch')!;
    expect(bulk.body.issueIdsOrKeys).toEqual(['PROJ-1', 'PROJ-2']);
    expect(bulk.body.expand).toEqual(['changelog']);
  });

  it('take back reassigns only what Baton assigned and closes the handover', async () => {
    const { repo, handlers } = await setup();
    await handlers.pass({ id: 'h1' }, as(OWNER));
    fake.reset();
    fake
      .on('POST', /^\/rest\/api\/3\/issue\/bulkfetch$/, () => ({
        body: {
          issues: [
            issue('PROJ-1', { assignee: { accountId: COVER.accountId, displayName: COVER.displayName, accountType: 'atlassian' } }),
            issue('PROJ-2', { assignee: { accountId: 'x-9', displayName: 'Xi', accountType: 'atlassian' } }),
          ],
        },
      }))
      .on('PUT', /assignee$/, () => ({ status: 204 }))
      .on('POST', /comment$/, () => ({ status: 201, body: { id: 'c9' } }))
      .on('GET', /^\/wiki\/api\/v2\/pages\/900$/, () => ({ body: { id: '900', title: 'Handover', version: { number: 1 }, body: { storage: { value: '<p>x</p>' } } } }))
      .on('PUT', /^\/wiki\/api\/v2\/pages\/900$/, () => ({ body: { id: '900' } }));
    const out = (await handlers.takeBack({ id: 'h1' }, as(OWNER))) as any;
    expect(fake.log((c) => c.method !== 'GET' && !c.path.endsWith('/bulkfetch'))).toEqual(['user PUT /rest/api/3/issue/PROJ-1/assignee', 'user POST /rest/api/3/issue/PROJ-1/comment', 'user PUT /wiki/api/v2/pages/900']);
    expect(fake.calls.find((c) => c.method === 'PUT' && c.path.endsWith('assignee'))!.body).toEqual({ accountId: OWNER.accountId });
    expect(fake.calls.find((c) => c.method === 'PUT' && c.path.endsWith('pages/900'))!.body.version.number).toBe(2);
    expect(out.handover.status).toBe('returned');
    expect(out.results.every((r: any) => r.ok)).toBe(true);
    expect(await repo.handoverForIssue('PROJ-1')).toBeUndefined();
    expect(await repo.listCovering(COVER.accountId)).toEqual([]);
    const idx = await repo.getOwnerIndex(OWNER.accountId);
    expect(idx.activeId).toBeUndefined();
    expect(idx.history).toEqual(['h1']);
  });
});

describe('gap resolvers', () => {
  beforeEach(() => {
    fake.reset();
    fakePassEndpoints();
  });

  it('pass accepts a spaceId and records the page result under itemId "page"', async () => {
    await setup();
    const { handlers } = await setup();
    const h = (await handlers.pass({ id: 'h1', spaceId: '777' }, as(OWNER))) as Handover;
    expect(fake.calls.find((c) => c.path === '/wiki/api/v2/pages')!.body.spaceId).toBe('777');
    expect(h.spaceId).toBe('777');
    expect(h.results!.find((r) => r.action === 'page')).toMatchObject({ itemId: 'page', ok: true });
  });

  it('takeBackPlan is owner only and plans from fresh data', async () => {
    const { handlers } = await setup();
    await handlers.pass({ id: 'h1' }, as(OWNER));
    fake.on('POST', /^\/rest\/api\/3\/issue\/bulkfetch$/, () => ({
      body: { issues: [issue('PROJ-1', { assignee: { accountId: COVER.accountId, displayName: COVER.displayName, accountType: 'atlassian' } }), issue('PROJ-2')] },
    }));
    const plan = (await handlers.takeBackPlan({ id: 'h1' }, as(OWNER))) as any;
    expect(plan.steps.find((s: any) => s.key === 'PROJ-1').action).toBe('reassign_to_owner');
    await expect(handlers.takeBackPlan({ id: 'h1' }, as(COVER))).rejects.toThrow(/Only the person/);
  });

  it('getLedger: owner and cover can read, a stranger cannot', async () => {
    const { repo, handlers } = await setup();
    await handlers.pass({ id: 'h1' }, as(OWNER));
    await repo.appendLedger('h1', [ledgerEntry()]);
    expect(((await handlers.getLedger({ id: 'h1' }, as(OWNER))) as any[]).length).toBe(1);
    expect(((await handlers.getLedger({ id: 'h1' }, as(COVER))) as any[]).length).toBe(1);
    await expect(handlers.getLedger({ id: 'h1' }, as(STRANGER))).rejects.toThrow(/someone else/);
  });
});

describe('drafts', () => {
  beforeEach(() => fake.reset());

  it('updateItems applies edits as the owner and marks lines edited', async () => {
    const { handlers } = await setup();
    const h = (await handlers.updateItems(
      { id: 'h1', items: [{ id: 'issue:PROJ-1', mode: 'watch', stateOfPlay: { next: 'Ask Lee.' } }, { id: 'page:55', include: false }] },
      as(OWNER),
    )) as Handover;
    const p1 = h.items.find((i) => i.id === 'issue:PROJ-1')!;
    expect(p1.mode).toBe('watch');
    expect(p1.stateOfPlay).toMatchObject({ next: 'Ask Lee.', stands: 'In progress.', source: 'edited' });
    expect(h.items.find((i) => i.id === 'page:55')!.include).toBe(false);
    await expect(handlers.updateItems({ id: 'h1', items: [{ id: 'page:55', mode: 'assign' }] }, as(OWNER))).rejects.toThrow(/not a valid choice/);
  });

  it('discardDraft removes the draft and its index entry', async () => {
    const { repo, handlers } = await setup();
    expect(await handlers.discardDraft({ id: 'h1' }, as(OWNER))).toEqual({ ok: true });
    expect(await repo.getHandover('h1')).toBeUndefined();
    expect((await repo.getOwnerIndex(OWNER.accountId)).draftId).toBeUndefined();
  });
});

describe('review fixes', () => {
  beforeEach(() => {
    fake.reset();
    fakePassEndpoints();
  });

  it('passes without Confluence: Jira steps run, the page step is recorded as skipped', async () => {
    const { handlers } = await setup(draftHandover({ spaceId: undefined, items: draftHandover().items.filter((i) => i.kind === 'issue') }));
    fake.on('GET', /^\/wiki\/api\/v2\/spaces$/, () => ({ status: 404, body: {} }));
    const h = (await handlers.pass({ id: 'h1' }, as(OWNER))) as Handover;
    expect(h.status).toBe('active');
    expect(h.page).toBeUndefined();
    expect(h.results!.find((r) => r.itemId === 'page')).toMatchObject({ ok: false, skipped: true, error: expect.stringMatching(/^Skipped: Confluence is not available/) });
    expect(h.results!.filter((r) => r.itemId !== 'page').every((r) => r.ok)).toBe(true);
    expect(failedSteps(h.results)).toHaveLength(0); // skipped on purpose: nothing to retry
    // Retry failed has nothing to do: it returns the handover as it is and touches nothing.
    fake.calls.length = 0;
    const again = (await handlers.retryFailed({ id: 'h1' }, as(OWNER))) as Handover;
    expect(again.results).toEqual(h.results);
    expect(fake.calls.filter((c) => c.method !== 'GET')).toHaveLength(0);
    expect(fake.calls.some((c) => c.path === '/wiki/api/v2/pages')).toBe(false);
  });

  it('scopes a handover per reader: item covers see only their items, nobody but the owner sees a draft', async () => {
    const DEF = { accountId: 'def-1', displayName: 'Dana Default' };
    const OTHER = { accountId: 'other-1', displayName: 'Omar Other' };
    const base = draftHandover();
    const h = draftHandover({
      status: 'active',
      passedAt: '2026-12-19T09:00:00.000Z',
      defaultCover: DEF,
      items: [base.items[0], { ...base.items[1], cover: OTHER }, base.items[2], { ...base.items[0], id: 'issue:PROJ-3', key: 'PROJ-3', include: false }],
    });
    const { repo, handlers } = await setup(h);
    await repo.indexIssue('PROJ-2', 'h1');
    await repo.appendLedger('h1', [ledgerEntry(), ledgerEntry({ issueKey: 'PROJ-2' })]);

    const forCover = (await handlers.getHandover({ id: 'h1' }, as(COVER))) as Handover;
    expect(forCover.items.map((i) => i.id)).toEqual(['issue:PROJ-1', 'page:55']);
    expect(((await handlers.getLedger({ id: 'h1' }, as(COVER))) as any[]).map((e) => e.issueKey)).toEqual(['PROJ-1']);
    expect(((await handlers.getHandover({ id: 'h1' }, as(DEF))) as Handover).items.map((i) => i.id)).toEqual(['issue:PROJ-1', 'issue:PROJ-2', 'page:55']);
    expect(((await handlers.getHandover({ id: 'h1' }, as(OWNER))) as Handover).items).toHaveLength(4);

    // Another item's brief: a cover of a different item needs Jira to show them the issue.
    fake.on('POST', /^\/rest\/api\/3\/issue\/bulkfetch$/, () => ({ body: { issues: [] } }));
    expect(await handlers.issueBrief({ issueKey: 'PROJ-2' }, as(COVER))).toBeNull();
    expect(((await handlers.issueBrief({ issueKey: 'PROJ-2' }, as(OTHER))) as any).item.key).toBe('PROJ-2');

    await repo.saveHandover({ ...h, status: 'draft' });
    await expect(handlers.getHandover({ id: 'h1' }, as(COVER))).rejects.toThrow('This handover belongs to someone else.');
    await expect(handlers.getHandover({ id: 'h1' }, as(DEF))).rejects.toThrow('This handover belongs to someone else.');
    expect(await handlers.issueBrief({ issueKey: 'PROJ-2' }, as(OTHER))).toBeNull();
  });

  it('stores each item\'s results as it finishes, so an interrupted pass keeps its progress', async () => {
    const { repo, handlers } = await setup();
    let storedAtPageComment: string[] = [];
    fake.on('POST', /^\/wiki\/api\/v2\/footer-comments$/, async () => {
      const mid = (await repo.getHandover('h1'))!;
      storedAtPageComment = (mid.results ?? []).filter((r) => r.ok).map((r) => `${r.itemId}|${r.action}`);
      return { body: { id: 'fc1' } };
    });
    const h = (await handlers.pass({ id: 'h1' }, as(OWNER))) as Handover;
    expect(storedAtPageComment).toEqual(expect.arrayContaining(['issue:PROJ-1|comment', 'issue:PROJ-1|assign', 'issue:PROJ-2|property']));
    expect(h.passStartedAt).toBeUndefined();
    expect((await repo.getHandover('h1'))!.passStartedAt).toBeUndefined();
  });

  it('refuses a second pass while one started less than 60 s ago', async () => {
    const running = await setup(draftHandover({ passStartedAt: new Date(NOW.getTime() - 10_000).toISOString() }));
    await expect(running.handlers.pass({ id: 'h1' }, as(OWNER))).rejects.toThrow(/already passing this handover/);
    expect(fake.calls).toHaveLength(0);
    const stale = await setup(draftHandover({ passStartedAt: new Date(NOW.getTime() - 120_000).toISOString() }));
    expect(((await stale.handlers.pass({ id: 'h1' }, as(OWNER))) as Handover).status).toBe('active');
  });

  it('take back leaves the issue index alone when a newer handover owns the key', async () => {
    const { repo, handlers } = await setup();
    await handlers.pass({ id: 'h1' }, as(OWNER));
    await repo.saveHandover(draftHandover({ id: 'h2', status: 'active' }));
    await repo.indexIssue('PROJ-1', 'h2');
    fake.on('POST', /^\/rest\/api\/3\/issue\/bulkfetch$/, () => ({ body: { issues: [issue('PROJ-1'), issue('PROJ-2')] } }));
    await handlers.takeBack({ id: 'h1' }, as(OWNER));
    expect((await repo.handoverForIssue('PROJ-1'))?.id).toBe('h2');
    expect(await repo.handoverForIssue('PROJ-2')).toBeUndefined();
  });

  it('site URL cache is per site and never keeps a failed lookup', async () => {
    let n = 0;
    fake.on('GET', /^\/rest\/api\/3\/serverInfo$/, () => (++n === 1 ? { status: 500, body: {} } : { body: { baseUrl: `https://site${n}.atlassian.net/` } }));
    expect(await siteUrlFor({ accountId: 'a', cloudId: 'c-1' })).toBe('');
    expect(await siteUrlFor({ accountId: 'a', cloudId: 'c-1' })).toBe('https://site2.atlassian.net');
    expect(await siteUrlFor({ accountId: 'a', cloudId: 'c-1' })).toBe('https://site2.atlassian.net'); // cached
    expect(await siteUrlFor({ accountId: 'a', cloudId: 'c-2' })).toBe('https://site3.atlassian.net');
  });
});

describe('no cover', () => {
  beforeEach(() => {
    fake.reset();
    fakePassEndpoints();
  });

  it('a pass with an item that has no cover records it as skipped, still comments, and retries nothing', async () => {
    const base = draftHandover();
    const items = base.items.filter((i) => i.kind === 'issue').map((i) => {
      const { cover: _c, ...rest } = i;
      return { ...rest, mode: 'assign' as const }; // an old draft: assign with no cover
    });
    const { handlers } = await setup(draftHandover({ items, defaultCover: undefined }));
    const h = (await handlers.pass({ id: 'h1' }, as(OWNER))) as Handover;
    expect(h.status).toBe('active');
    expect(h.results!.filter((r) => r.action === 'assign').every((r) => r.skipped === true && r.ok === false)).toBe(true);
    expect(h.results!.filter((r) => r.action === 'comment').every((r) => r.ok)).toBe(true);
    expect(failedSteps(h.results)).toHaveLength(0);
    expect(fake.calls.some((c) => c.path.endsWith('/assignee'))).toBe(false);
  });

  it('take back with nothing to take back still closes the handover (status returned) and writes the Returned line', async () => {
    const base = draftHandover();
    const { repo, handlers } = await setup(draftHandover({ status: 'active', passedAt: '2026-12-19T09:00:00.000Z', page: { id: '900', url: `${SITE}/wiki/spaces/T/pages/900`, title: 'Handover' }, items: base.items.filter((i) => i.kind === 'issue').map((i) => ({ ...i, mode: 'none' as const })) }));
    fake
      .on('POST', /^\/rest\/api\/3\/issue\/bulkfetch$/, () => ({ body: { issues: [issue('PROJ-1'), issue('PROJ-2')] } }))
      .on('GET', /^\/wiki\/api\/v2\/pages\/900/, () => ({ body: { id: '900', title: 'Handover', version: { number: 1 }, body: { storage: { value: '<p>x</p>' } } } }))
      .on('PUT', /^\/wiki\/api\/v2\/pages\/900/, () => ({ body: { id: '900' } }));
    const out = (await handlers.takeBack({ id: 'h1', itemIds: [] }, as(OWNER))) as { handover: Handover; results: { action: string }[] };
    expect(out.handover.status).toBe('returned');
    expect(out.results.filter((r) => r.action === 'unassign_back')).toHaveLength(0);
    expect(fake.calls.some((c) => c.path.endsWith('/assignee'))).toBe(false);
    expect((await repo.getHandover('h1'))?.status).toBe('returned');
  });
});
