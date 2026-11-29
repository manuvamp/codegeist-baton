// Baton's storage layout (docs/DESIGN.md "Storage keys") over a Store. Pure.
import type { Store } from './store';
import type { Handover, LedgerEntry, Person } from './types';

export interface OwnerIndex { draftId?: string; activeId?: string; history: string[] }
export interface DemoState { issueKeys: string[]; pageId?: string; projectKey?: string; colleagues?: Person[]; createdBy?: string }

export const ITEMS_PER_CHUNK = 40;

type StoredHandover = Omit<Handover, 'items'> & { items: []; itemChunks: number };

const K = {
  handover: (id: string) => `handover:${id}`,
  items: (id: string, n: number) => `handover:${id}:items:${n}`,
  owner: (id: string) => `owner:${id}`,
  cover: (id: string) => `cover:${id}`,
  issue: (key: string) => `issue:${key}`,
  ledgerPrefix: (id: string) => `ledger:${id}:`,
  ledger: (id: string, atMs: number, rand: string) => `ledger:${id}:${String(Math.max(0, Math.floor(atMs))).padStart(13, '0')}:${rand}`,
  demo: 'settings:demo',
};

function shortRandom(): string {
  return Math.random().toString(36).slice(2, 10).padEnd(8, '0');
}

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
    const ledger = await this.store.list<LedgerEntry>(K.ledgerPrefix(id));
    for (let i = 0; i < ledger.length; i += 20) await Promise.all(ledger.slice(i, i + 20).map((e) => this.store.delete(e.key)));
  }

  async getOwnerIndex(accountId: string): Promise<OwnerIndex> {
    return (await this.store.get<OwnerIndex>(K.owner(accountId))) ?? { history: [] };
  }

  async setOwnerIndex(accountId: string, idx: OwnerIndex): Promise<void> {
    await this.store.set(K.owner(accountId), { ...idx, history: idx.history ?? [] });
  }

  // addCovering / removeCovering and setOwnerIndex are read-modify-write, but they run only from
  // user actions (pass, take back, draft edits) of one person at a time, never from concurrent Jira
  // events, so they do not need the one-key-per-entry treatment the ledger got.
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

  /** Removes issue:<key> only while it still points at this handover (a newer one may own the key). */
  async unindexIssueIf(issueKey: string, handoverId: string): Promise<void> {
    const idx = await this.store.get<{ handoverId: string }>(K.issue(issueKey));
    if (idx?.handoverId === handoverId) await this.store.delete(K.issue(issueKey));
  }

  async handoverForIssue(issueKey: string): Promise<Handover | undefined> {
    const idx = await this.store.get<{ handoverId: string }>(K.issue(issueKey));
    return idx ? this.getHandover(idx.handoverId) : undefined;
  }

  /**
   * One KVS key per entry, written once and never read back to modify: two Jira events for the same
   * handover arriving together (an assign also fires an update) cannot overwrite each other.
   * Key: ledger:<handoverId>:<at epoch ms, 13 digits>:<random>.
   */
  async appendLedger(handoverId: string, entries: LedgerEntry[]): Promise<void> {
    await Promise.all(
      entries.map((e) => {
        const ms = Date.parse(e.at);
        return this.store.set(K.ledger(handoverId, Number.isNaN(ms) ? 0 : ms, shortRandom()), e);
      }),
    );
  }

  /** All entries of a handover, oldest first (by `at`, then key). */
  async readLedger(handoverId: string): Promise<LedgerEntry[]> {
    const rows = await this.store.list<LedgerEntry>(K.ledgerPrefix(handoverId));
    return rows
      .filter((r) => r.value && typeof r.value === 'object' && !Array.isArray(r.value))
      .sort((a, b) => (Date.parse(a.value.at) || 0) - (Date.parse(b.value.at) || 0) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
      .map((r) => r.value);
  }

  async getDemo(): Promise<DemoState | undefined> {
    return this.store.get<DemoState>(K.demo);
  }

  async setDemo(d: DemoState | undefined): Promise<void> {
    if (d === undefined) await this.store.delete(K.demo);
    else await this.store.set(K.demo, d);
  }
}
