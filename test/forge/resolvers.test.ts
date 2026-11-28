import { beforeEach, describe, expect, it, vi } from 'vitest';
import { COVER, draftHandover, fake, fakePassEndpoints, issue, ledgerEntry, OWNER, SITE, STRANGER, authError } from './fakeForge';

vi.mock('@forge/api', async () => (await import('./fakeForge')).forgeApiMock());
vi.mock('@forge/kvs', async () => (await import('./fakeForge')).forgeKvsMock());

import { MemoryStore } from '../../src/core/store';
import { Repo } from '../../src/core/repo';
import { createHandlers } from '../../src/forge/resolvers';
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
