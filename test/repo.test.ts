import { describe, expect, it } from 'vitest';
import { ITEMS_PER_CHUNK, Repo } from '../src/core/repo';
import { MemoryStore } from '../src/core/store';
import type { Handover, LedgerEntry } from '../src/core/types';
import { item, scenarioHandover } from './fixtures/recap/scenario';

const many = (n: number): Handover => ({
  ...scenarioHandover(),
  id: 'big',
  items: Array.from({ length: n }, (_, i) => item({ key: `P-${i}`, title: `Item ${i}` })),
});

const entries = (n: number, from = 0): LedgerEntry[] =>
  Array.from({ length: n }, (_, i) => ({ handoverId: 'h1', issueKey: `P-${from + i}`, type: 'commented', at: `2026-12-24T00:00:${String((from + i) % 60).padStart(2, '0')}.000Z` }));

describe('MemoryStore', () => {
  it('clones on set and get, so callers cannot mutate stored values', async () => {
    const s = new MemoryStore();
    const v = { a: [1] };
    await s.set('k', v);
    v.a.push(2);
    const got = await s.get<{ a: number[] }>('k');
    expect(got).toEqual({ a: [1] });
    got!.a.push(3);
    expect(await s.get('k')).toEqual({ a: [1] });
    await s.delete('k');
    expect(await s.get('k')).toBeUndefined();
    await expect(s.set('u', undefined)).rejects.toThrow();
  });
});

describe('Repo', () => {
  it('uses the injected id generator, and a random short id by default', () => {
    let n = 0;
    expect(new Repo(new MemoryStore(), () => `id${++n}`).newId()).toBe('id1');
    const a = new Repo(new MemoryStore()).newId();
    const b = new Repo(new MemoryStore()).newId();
    expect(a).toMatch(/^[0-9a-f]{16}$/);
    expect(a).not.toBe(b);
  });

  it('round-trips a handover and splits items into chunks of 40', async () => {
    const store = new MemoryStore();
    const repo = new Repo(store);
    const h = many(95);
    await repo.saveHandover(h);
    expect(store.keys()).toEqual(['handover:big', 'handover:big:items:0', 'handover:big:items:1', 'handover:big:items:2']);
    expect((await store.get<unknown[]>('handover:big:items:0'))!.length).toBe(ITEMS_PER_CHUNK);
    expect((await store.get<{ items: unknown[] }>('handover:big'))!.items).toEqual([]);
    expect(await repo.getHandover('big')).toEqual(h);
  });

  it('removes leftover chunks when a handover shrinks, and deletes everything', async () => {
    const store = new MemoryStore();
    const repo = new Repo(store);
    await repo.saveHandover(many(95));
    await repo.saveHandover(many(10));
    expect(store.keys()).toEqual(['handover:big', 'handover:big:items:0']);
    expect((await repo.getHandover('big'))!.items).toHaveLength(10);
    await repo.saveHandover({ ...many(0) });
    expect((await repo.getHandover('big'))!.items).toEqual([]);
    await repo.appendLedger('big', entries(3));
    await repo.deleteHandover('big');
    expect(store.keys()).toEqual([]);
    expect(await repo.getHandover('big')).toBeUndefined();
  });

  it('does not share item objects with the caller', async () => {
    const repo = new Repo(new MemoryStore());
    const h = scenarioHandover();
    await repo.saveHandover(h);
    h.items[0].title = 'changed after save';
    const got = (await repo.getHandover('h1'))!;
    expect(got.items[0].title).toBe('Payment retries fail for EU cards');
    got.items[0].title = 'changed after get';
    expect((await repo.getHandover('h1'))!.items[0].title).toBe('Payment retries fail for EU cards');
  });

  it('keeps the owner index with a default', async () => {
    const repo = new Repo(new MemoryStore());
    expect(await repo.getOwnerIndex('u-manu')).toEqual({ history: [] });
    await repo.setOwnerIndex('u-manu', { activeId: 'h1', history: ['h0'] });
    expect(await repo.getOwnerIndex('u-manu')).toEqual({ activeId: 'h1', history: ['h0'] });
  });

  it('tracks who covers which handover, without duplicates', async () => {
    const store = new MemoryStore();
    const repo = new Repo(store);
    await repo.saveHandover(scenarioHandover());
    await repo.addCovering('u-priya', 'h1');
    await repo.addCovering('u-priya', 'h1');
    await repo.addCovering('u-priya', 'gone');
    expect(await store.get('cover:u-priya')).toEqual(['h1', 'gone']);
    expect((await repo.listCovering('u-priya')).map((h) => h.id)).toEqual(['h1']);
    await repo.removeCovering('u-priya', 'h1');
    await repo.removeCovering('u-priya', 'gone');
    expect(await store.get('cover:u-priya')).toBeUndefined();
    expect(await repo.listCovering('u-priya')).toEqual([]);
  });

  it('indexes issues to their handover', async () => {
    const repo = new Repo(new MemoryStore());
    await repo.saveHandover(scenarioHandover());
    await repo.indexIssue('PAY-12', 'h1');
    expect((await repo.handoverForIssue('PAY-12'))?.id).toBe('h1');
    expect(await repo.handoverForIssue('PAY-99')).toBeUndefined();
    await repo.unindexIssue('PAY-12');
    expect(await repo.handoverForIssue('PAY-12')).toBeUndefined();
  });

  it('writes one key per ledger entry and reads them back ordered by at', async () => {
    const store = new MemoryStore();
    const repo = new Repo(store);
    expect(await repo.readLedger('h1')).toEqual([]);
    await repo.appendLedger('h1', []);
    expect(store.keys()).toEqual([]);
    const late = { ...entries(1)[0], issueKey: 'LATE', at: '2026-12-25T00:00:00.000Z' };
    const early = { ...entries(1)[0], issueKey: 'EARLY', at: '2026-12-24T00:00:00.000Z' };
    await repo.appendLedger('h1', [late]);
    await repo.appendLedger('h1', [early]);
    await repo.appendLedger('h12', [{ ...early, handoverId: 'h12', issueKey: 'OTHER' }]);
    expect(store.keys().filter((k) => k.startsWith('ledger:h1:'))).toHaveLength(2);
    expect(store.keys().find((k) => k.startsWith('ledger:h1:'))).toMatch(/^ledger:h1:\d{13}:[a-z0-9]+$/);
    expect((await repo.readLedger('h1')).map((e) => e.issueKey)).toEqual(['EARLY', 'LATE']);
    expect((await repo.readLedger('h12')).map((e) => e.issueKey)).toEqual(['OTHER']);
  });

  it('keeps every entry when appends run at the same time', async () => {
    const store = new MemoryStore();
    const repo = new Repo(store);
    // Two events at the very same millisecond, 20 appends in flight at once.
    const same = '2026-12-24T10:00:00.000Z';
    await Promise.all(Array.from({ length: 20 }, (_, i) => repo.appendLedger('h1', [{ handoverId: 'h1', issueKey: `P-${i}`, type: 'commented', at: i < 10 ? same : `2026-12-24T10:00:${String(i).padStart(2, '0')}.000Z` }])));
    const all = await repo.readLedger('h1');
    expect(all).toHaveLength(20);
    expect(new Set(all.map((e) => e.issueKey)).size).toBe(20);
    const times = all.map((e) => Date.parse(e.at));
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(store.keys()).toHaveLength(20);
  });

  it('lists keys by prefix in key order', async () => {
    const s = new MemoryStore();
    await s.set('a:2', 2);
    await s.set('a:1', 1);
    await s.set('b:1', 3);
    expect(await s.list<number>('a:')).toEqual([{ key: 'a:1', value: 1 }, { key: 'a:2', value: 2 }]);
    expect(await s.list('zzz')).toEqual([]);
  });

  it('stores and clears demo state', async () => {
    const repo = new Repo(new MemoryStore());
    expect(await repo.getDemo()).toBeUndefined();
    await repo.setDemo({ issueKeys: ['DEMO-1'], pageId: '9', projectKey: 'DEMO' });
    expect(await repo.getDemo()).toEqual({ issueKeys: ['DEMO-1'], pageId: '9', projectKey: 'DEMO' });
    await repo.setDemo(undefined);
    expect(await repo.getDemo()).toBeUndefined();
  });
});
