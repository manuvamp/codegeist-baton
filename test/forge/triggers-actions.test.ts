import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authError, COVER, draftHandover, fake, issue, kvsData, ledgerEntry, OWNER, SITE, STRANGER } from './fakeForge';

vi.mock('@forge/api', async () => (await import('./fakeForge')).forgeApiMock());
vi.mock('@forge/kvs', async () => (await import('./fakeForge')).forgeKvsMock());

import { MemoryStore } from '../../src/core/store';
import { Repo } from '../../src/core/repo';
import type { JiraEvent } from '../../src/core/raw';
import { handleIssueEvent } from '../../src/forge/triggers';
import { KvsStore } from '../../src/forge/kvsStore';
import { CONSENT_MESSAGE, getHandoverDraft, getIssueBrief, saveStateOfPlay, setActionDeps, whatsWaitingOnMe, getRecap } from '../../src/forge/actions';

const NOW = new Date('2026-12-26T12:00:00.000Z');

async function activeRepo() {
  const repo = new Repo(new MemoryStore());
  const h = draftHandover({ status: 'active', passedAt: '2026-12-20T09:00:00.000Z' });
  await repo.saveHandover(h);
  await repo.indexIssue('PROJ-1', 'h1');
  return { repo, deps: { repo, clock: () => NOW } };
}

function commentEvent(key: string, by = COVER.accountId, ts = Date.parse('2026-12-26T10:00:00.000Z')): JiraEvent {
  return {
    eventType: 'avi:jira:commented:issue',
    issue: { id: '1', key, fields: { summary: 'x' } },
    atlassianId: by,
    comment: { id: 'c5', author: { accountId: by, displayName: 'Priya Shah', accountType: 'atlassian' }, body: 'Halfway there.', created: new Date(ts).toISOString() },
    timestamp: ts,
  };
}

describe('trigger handler', () => {
  it('ignores issues that are not in an active handover', async () => {
    const { repo, deps } = await activeRepo();
    expect(await handleIssueEvent(commentEvent('OTHER-1'), deps)).toBe(0);
    expect(await repo.readLedger('h1')).toEqual([]);
  });

  it('appends ledger entries for a handed-over issue', async () => {
    const { repo, deps } = await activeRepo();
    const n = await handleIssueEvent(commentEvent('PROJ-1'), deps);
    expect(n).toBeGreaterThan(0);
    const ledger = await repo.readLedger('h1');
    expect(ledger[0]).toMatchObject({ handoverId: 'h1', issueKey: 'PROJ-1', type: 'commented' });
  });

  it("skips the echo of the owner's own pass and app-generated events", async () => {
    const { repo, deps } = await activeRepo();
    expect(await handleIssueEvent(commentEvent('PROJ-1', OWNER.accountId, Date.parse('2026-12-20T09:02:00.000Z')), deps)).toBe(0);
    expect(await handleIssueEvent({ ...commentEvent('PROJ-1'), selfGenerated: true }, deps)).toBe(0);
    expect(await repo.readLedger('h1')).toEqual([]);
  });

  it('ignores returned handovers', async () => {
    const { repo, deps } = await activeRepo();
    await repo.saveHandover(draftHandover({ status: 'returned', passedAt: '2026-12-20T09:00:00.000Z' }));
    expect(await handleIssueEvent(commentEvent('PROJ-1'), deps)).toBe(0);
  });
});

describe('KvsStore', () => {
  it('reads, writes and deletes through @forge/kvs', async () => {
    kvsData.clear();
    const s = new KvsStore();
    await s.set('issue:PROJ-1', { handoverId: 'h1' });
    expect(await s.get('issue:PROJ-1')).toEqual({ handoverId: 'h1' });
    await s.delete('issue:PROJ-1');
    expect(await s.get('issue:PROJ-1')).toBeUndefined();
  });

  it('lists by key prefix across cursor pages (100 per page)', async () => {
    kvsData.clear();
    const s = new KvsStore();
    for (let i = 0; i < 250; i++) await s.set(`ledger:h1:${String(i).padStart(13, '0')}:x`, { i });
    await s.set('ledger:h2:0000000000000:x', { other: true });
    const rows = await s.list<{ i: number }>('ledger:h1:');
    expect(rows).toHaveLength(250);
    expect(rows[249].value.i).toBe(249);
    expect(await s.list('nothing:')).toEqual([]);
  });

  it('keeps all ledger entries when a Repo on KVS appends concurrently', async () => {
    kvsData.clear();
    const repo = new Repo(new KvsStore());
    await Promise.all(Array.from({ length: 20 }, (_, i) => repo.appendLedger('h1', [ledgerEntry({ issueKey: `P-${i}`, at: '2026-12-26T10:00:00.000Z' })])));
    expect(await repo.readLedger('h1')).toHaveLength(20);
  });
});

describe('Rovo actions', () => {
  beforeEach(() => fake.reset());

  it('identify the caller from context.accountId, never from inputs', async () => {
    const repo = new Repo(new MemoryStore());
    await repo.saveHandover(draftHandover());
    await repo.setOwnerIndex(OWNER.accountId, { draftId: 'h1', history: [] });
    setActionDeps({ repo, clock: () => NOW });

    const mine = await getHandoverDraft({}, { accountId: OWNER.accountId });
    expect(mine).toContain('Handover h1 (draft)');
    expect(mine).toContain('ID to copy exactly into save-state-of-play: issue:PROJ-1');

    const theirs = await getHandoverDraft({ handoverId: 'h1', accountId: OWNER.accountId }, { accountId: STRANGER.accountId });
    expect(theirs).toMatch(/^Baton could not read the handover draft: Only the person/);

    const items = JSON.stringify([{ id: 'issue:PROJ-1', stands: 'Rovo stands.', waitingOn: 'Rovo waits.', next: 'Rovo next.' }]);
    expect(await saveStateOfPlay({ handoverId: 'h1', items }, { accountId: STRANGER.accountId })).toMatch(/Only the person/);
    const ok = await saveStateOfPlay({ handoverId: 'h1', items: '```json\n' + items + '\n```' }, { accountId: OWNER.accountId });
    expect(ok).toMatch(/^Saved the state of play for 1 item in handover h1/);
    const saved = (await repo.getHandover('h1'))!.items.find((i) => i.id === 'issue:PROJ-1')!;
    expect(saved.stateOfPlay).toMatchObject({ stands: 'Rovo stands.', source: 'rovo' });

    expect(await getHandoverDraft({}, {})).toMatch(/could not tell who you are/);
    // An accountId inside the payload is never trusted.
    expect(await getHandoverDraft({ context: { accountId: OWNER.accountId } }, {})).toMatch(/could not tell who you are/);
    expect(await getHandoverDraft({}, { principal: { accountId: OWNER.accountId } })).toContain('Handover h1 (draft)');
    setActionDeps(undefined);
  });

  it('returns the plain consent message on a 401 from asUser', async () => {
    setActionDeps({ repo: new Repo(new MemoryStore()), clock: () => NOW });
    fake.on('POST', /^\/rest\/api\/3\/search\/jql$/, () => {
      throw authError();
    });
    expect(await whatsWaitingOnMe({}, { accountId: OWNER.accountId })).toBe(CONSENT_MESSAGE);
    expect(CONSENT_MESSAGE).toBe('Baton needs your permission first. Open Baton once in Jira or ask Baton in Rovo chat, then try again.');
    setActionDeps(undefined);
  });

  it('get-issue-brief gives the handover, the ledger and the last comments in compact text', async () => {
    const { repo, deps } = await activeRepo();
    await repo.appendLedger('h1', [ledgerEntry()]);
    setActionDeps(deps);
    fake.on('POST', /^\/rest\/api\/3\/issue\/bulkfetch$/, () => ({
      body: {
        issues: [
          issue('PROJ-1', {
            assignee: { accountId: COVER.accountId, displayName: COVER.displayName },
            comment: { comments: [{ id: '1', author: { accountId: COVER.accountId, displayName: COVER.displayName }, created: '2026-12-26T10:00:00.000Z', body: 'Done the first half.' }] },
          }),
        ],
      },
    }));
    const out = await getIssueBrief({ issueKey: 'proj-1' }, { accountId: COVER.accountId });
    expect(out).toContain('PROJ-1');
    expect(out).toContain('handed over by Manu Parasuraman to Priya Shah');
    expect(out).toContain('Since the handover:');
    expect(out).toContain('Last comments (newest first):');
    expect(out).not.toContain('{"');
    expect(await getIssueBrief({ issueKey: 'not a key' }, { accountId: COVER.accountId })).toMatch(/is not a Jira issue key/);
    setActionDeps(undefined);
  });

  it('save-state-of-play maps mangled ids to the right item and names the ones it cannot place', async () => {
    const repo = new Repo(new MemoryStore());
    await repo.saveHandover(draftHandover());
    await repo.setOwnerIndex(OWNER.accountId, { draftId: 'h1', history: [] });
    setActionDeps({ repo, clock: () => NOW });
    const line = (id: string) => ({ id, stands: `S ${id}`, waitingOn: 'W', next: 'N' });
    const items = JSON.stringify([line('issue:page:55'), line('PROJ-1'), line('55'), line('issue:PROJ-77')]);
    const out = await saveStateOfPlay({ handoverId: 'h1', items }, { accountId: OWNER.accountId });
    expect(out).toMatch(/^Saved the state of play for 3 items/);
    expect(out).toContain('"issue:PROJ-77"'); // the unknown id, by name
    expect(out).toContain('Valid ids: issue:PROJ-1, issue:PROJ-2, page:55');
    const h = (await repo.getHandover('h1'))!;
    expect(h.items.find((i) => i.id === 'page:55')!.stateOfPlay).toMatchObject({ source: 'rovo', stands: 'S 55' }); // the last of the two page lines wins
    expect(h.items.find((i) => i.id === 'issue:PROJ-1')!.stateOfPlay).toMatchObject({ source: 'rovo', stands: 'S PROJ-1' });
    expect(h.items.find((i) => i.id === 'issue:PROJ-2')!.stateOfPlay.source).toBe('template');
    const draft = await getHandoverDraft({}, { accountId: OWNER.accountId });
    expect(draft).toContain('ID to copy exactly into save-state-of-play: page:55');
    expect(draft).toContain('never "issue:page:123"');
    setActionDeps(undefined);
  });

  it('get-issue-brief tells the agent who is asking and words the lines about the owner for a cover', async () => {
    const { repo, deps } = await activeRepo();
    const h = (await repo.getHandover('h1'))!;
    await repo.saveHandover({ ...h, items: h.items.map((i) => (i.id === 'issue:PROJ-1' ? { ...i, stateOfPlay: { ...i.stateOfPlay, stands: 'Backlog. Due Dec 8, while you are away.' } } : i)) });
    setActionDeps(deps);
    fake.on('POST', /^\/rest\/api\/3\/issue\/bulkfetch$/, () => ({ body: { issues: [issue('PROJ-1')] } }));
    const asCover = await getIssueBrief({ issueKey: 'PROJ-1' }, { accountId: COVER.accountId });
    expect(asCover).toContain('Viewer: a cover, NOT the owner. Refer to the owner by name (Manu)');
    expect(asCover).toContain('Due Dec 8, during the handover.');
    expect(asCover).not.toContain('while you are away');
    const asOwner = await getIssueBrief({ issueKey: 'PROJ-1' }, { accountId: OWNER.accountId });
    expect(asOwner).toContain('Viewer: the owner');
    expect(asOwner).toContain('while you are away');
    setActionDeps(undefined);
  });

  it('get-recap refuses a cover asking for the owner\'s handover by id', async () => {
    const { deps } = await activeRepo();
    setActionDeps(deps);
    expect(await getRecap({ handoverId: 'h1' }, { accountId: COVER.accountId })).toMatch(/Only the person/);
    expect(await getRecap({}, { accountId: COVER.accountId })).toMatch(/no passed handover/);
    setActionDeps(undefined);
  });
});

void SITE;
