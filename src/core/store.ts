// Key-value storage behind an interface, so core logic and tests never touch @forge/kvs. Pure.

export interface Store {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
  delete(key: string): Promise<void>;
  /** Every entry whose key starts with `prefix` (all pages), in key order. */
  list<T>(prefix: string): Promise<{ key: string; value: T }[]>;
}

/** In-memory store for tests. Values are JSON-cloned on the way in and out, like a real KV store. */
export class MemoryStore implements Store {
  private data = new Map<string, string>();

  async get<T>(key: string): Promise<T | undefined> {
    const raw = this.data.get(key);
    return raw === undefined ? undefined : (JSON.parse(raw) as T);
  }

  async set<T>(key: string, value: T): Promise<void> {
    if (value === undefined) throw new Error(`Cannot store undefined under ${key}`);
    this.data.set(key, JSON.stringify(value));
  }

  async delete(key: string): Promise<void> {
    this.data.delete(key);
  }

  async list<T>(prefix: string): Promise<{ key: string; value: T }[]> {
    return [...this.data.keys()]
      .filter((k) => k.startsWith(prefix))
      .sort()
      .map((key) => ({ key, value: JSON.parse(this.data.get(key)!) as T }));
  }

  /** Test helper: all keys, sorted. */
  keys(): string[] {
    return [...this.data.keys()].sort();
  }
}
