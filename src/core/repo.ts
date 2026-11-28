// Baton's storage layout (docs/DESIGN.md "Storage keys") over a Store. Pure.
import type { Store } from './store';
import type { Handover, LedgerEntry } from './types';

export interface OwnerIndex { draftId?: string; activeId?: string; history: string[] }
export interface DemoState { issueKeys: string[]; pageId?: string; projectKey?: string }

export const ITEMS_PER_CHUNK = 40;
export const LEDGER_PER_CHUNK = 200;

type StoredHandover = Omit<Handover, 'items'> & { items: []; itemChunks: number };
interface LedgerMeta { chunks: number; count: number }

const K = {
  handover: (id: string) => `handover:${id}`,
  items: (id: string, n: number) => `handover:${id}:items:${n}`,
  owner: (id: string) => `owner:${id}`,
  cover: (id: string) => `cover:${id}`,
  issue: (key: string) => `issue:${key}`,
  ledger: (id: string, n: number) => `ledger:${id}:${n}`,
  ledgerMeta: (id: string) => `ledgermeta:${id}`,
  demo: 'settings:demo',
};

function defaultId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return c.randomUUID().replace(/-/g, '').slice(0, 16);
  let s = '';
  for (let i = 0; i < 16; i++) s += Math.floor(Math.random() * 16).toString(16);
  return s;
}

export class Repo {
  constructor(private store: Store, private idGen: () => string = defaultId) {}

  newId(): string {
    return this.idGen();
  }

  async saveHandover(h: Handover): Promise<void> {
    const prev = await this.store.get<StoredHandover>(K.handover(h.id));
    const chunks: Handover['items'][] = [];
    for (let i = 0; i < h.items.length; i += ITEMS_PER_CHUNK) chunks.push(h.items.slice(i, i + ITEMS_PER_CHUNK));
    for (let n = 0; n < chunks.length; n++) await this.store.set(K.items(h.id, n), chunks[n]);
    for (let n = chunks.length; n < (prev?.itemChunks ?? 0); n++) await this.store.delete(K.items(h.id, n));
    const stored: StoredHandover = { ...h, items: [], itemChunks: chunks.length };
    await this.store.set(K.handover(h.id), stored);
  }

  async getHandover(id: string): Promise<Handover | undefined> {
    const stored = await this.store.get<StoredHandover>(K.handover(id));
    if (!stored) return undefined;
    const { itemChunks, ...rest } = stored;
    const items: Handover['items'] = [];
    for (let n = 0; n < (itemChunks ?? 0); n++) items.push(...((await this.store.get<Handover['items']>(K.items(id, n))) ?? []));
    return { ...rest, items };
  }

  async deleteHandover(id: string): Promise<void> {
    const stored = await this.store.get<StoredHandover>(K.handover(id));
    for (let n = 0; n < (stored?.itemChunks ?? 0); n++) await this.store.delete(K.items(id, n));
    await this.store.delete(K.handover(id));
    const meta = await this.store.get<LedgerMeta>(K.ledgerMeta(id));
    for (let n = 0; n < (meta?.chunks ?? 0); n++) await this.store.delete(K.ledger(id, n));
    await this.store.delete(K.ledgerMeta(id));
  }

  async getOwnerIndex(accountId: string): Promise<OwnerIndex> {
    return (await this.store.get<OwnerIndex>(K.owner(accountId))) ?? { history: [] };
  }

  async setOwnerIndex(accountId: string, idx: OwnerIndex): Promise<void> {
    await this.store.set(K.owner(accountId), { ...idx, history: idx.history ?? [] });
  }

  async addCovering(accountId: string, handoverId: string): Promise<void> {
    const ids = (await this.store.get<string[]>(K.cover(accountId))) ?? [];
    if (!ids.includes(handoverId)) await this.store.set(K.cover(accountId), [...ids, handoverId]);
  }

  async removeCovering(accountId: string, handoverId: string): Promise<void> {
    const ids = (await this.store.get<string[]>(K.cover(accountId))) ?? [];
    const next = ids.filter((x) => x !== handoverId);
    if (next.length) await this.store.set(K.cover(accountId), next);
    else await this.store.delete(K.cover(accountId));
  }

  async listCovering(accountId: string): Promise<Handover[]> {
    const ids = (await this.store.get<string[]>(K.cover(accountId))) ?? [];
    const out: Handover[] = [];
    for (const id of ids) {
      const h = await this.getHandover(id);
      if (h) out.push(h);
    }
    return out;
  }

  async indexIssue(issueKey: string, handoverId: string): Promise<void> {
    await this.store.set(K.issue(issueKey), { handoverId });
  }

  async unindexIssue(issueKey: string): Promise<void> {
    await this.store.delete(K.issue(issueKey));
  }

  async handoverForIssue(issueKey: string): Promise<Handover | undefined> {
    const idx = await this.store.get<{ handoverId: string }>(K.issue(issueKey));
    return idx ? this.getHandover(idx.handoverId) : undefined;
  }

  /** Appends in chunks of 200. Not safe against two concurrent appends to the same handover. */
  async appendLedger(handoverId: string, entries: LedgerEntry[]): Promise<void> {
    if (!entries.length) return;
    const meta = (await this.store.get<LedgerMeta>(K.ledgerMeta(handoverId))) ?? { chunks: 0, count: 0 };
    let n = Math.max(meta.chunks - 1, 0);
    let chunk = meta.chunks ? ((await this.store.get<LedgerEntry[]>(K.ledger(handoverId, n))) ?? []) : [];
    const queue = [...entries];
    while (queue.length) {
      if (chunk.length >= LEDGER_PER_CHUNK) {
        await this.store.set(K.ledger(handoverId, n), chunk);
        n++;
        chunk = [];
      }
      chunk.push(...queue.splice(0, LEDGER_PER_CHUNK - chunk.length));
    }
    await this.store.set(K.ledger(handoverId, n), chunk);
    await this.store.set(K.ledgerMeta(handoverId), { chunks: n + 1, count: meta.count + entries.length });
  }

  async readLedger(handoverId: string): Promise<LedgerEntry[]> {
    const meta = await this.store.get<LedgerMeta>(K.ledgerMeta(handoverId));
    const out: LedgerEntry[] = [];
    for (let n = 0; n < (meta?.chunks ?? 0); n++) out.push(...((await this.store.get<LedgerEntry[]>(K.ledger(handoverId, n))) ?? []));
    return out;
  }

  async getDemo(): Promise<DemoState | undefined> {
    return this.store.get<DemoState>(K.demo);
  }

  async setDemo(d: DemoState | undefined): Promise<void> {
    if (d === undefined) await this.store.delete(K.demo);
    else await this.store.set(K.demo, d);
  }
}
