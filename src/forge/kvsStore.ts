// Store over Forge Key-Value Store (@forge/kvs). Keys follow docs/DESIGN.md "Storage keys".
// KVS keys allow letters, digits and : . _ - # and spaces (max 500 chars); Baton keys fit.
import { kvs } from '@forge/kvs';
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
}
