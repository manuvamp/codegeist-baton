// Store over Forge Key-Value Store (@forge/kvs). Keys follow docs/DESIGN.md "Storage keys".
// KVS keys allow letters, digits and : . _ - # and spaces (max 500 chars); Baton keys fit.
import { kvs, WhereConditions } from '@forge/kvs';
import type { Store } from '../core/store';

export class KvsStore implements Store {
  async get<T>(key: string): Promise<T | undefined> {
    const v = await kvs.get<T>(key);
    return v === null ? undefined : v;
  }

  async set<T>(key: string, value: T): Promise<void> {
    if (value === undefined) {
      await kvs.delete(key);
      return;
    }
    await kvs.set<T>(key, value);
  }

  async delete(key: string): Promise<void> {
    await kvs.delete(key);
  }

  /** Query API: keys beginning with `prefix`, 100 per page, following nextCursor (capped at 10,000 entries). */
  async list<T>(prefix: string): Promise<{ key: string; value: T }[]> {
    const out: { key: string; value: T }[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < 100; page++) {
      let q = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(100);
      if (cursor) q = q.cursor(cursor);
      const res = await q.getMany<T>();
      for (const r of res.results) out.push({ key: r.key, value: r.value });
      cursor = res.nextCursor;
      if (!cursor) break;
    }
    return out;
  }
}
