// Who to name first when several people cover a handover. Pure.
import type { Person, WorkItem } from './types';

/**
 * The distinct covers of the given items in the order they should be named: the default cover first when
 * they cover something (the owner picked them, so "Baton passed to Ryan and 1 other" reads right), then
 * by number of items, most first; ties keep the order they first appear in.
 */
export function coversInOrder(items: Pick<WorkItem, 'cover'>[], defaultCover?: Person): Person[] {
  const seen = new Map<string, { p: Person; n: number; first: number }>();
  items.forEach((i, idx) => {
    if (!i.cover) return;
    const e = seen.get(i.cover.accountId) ?? { p: i.cover, n: 0, first: idx };
    e.n += 1;
    seen.set(i.cover.accountId, e);
  });
  return [...seen.values()]
    .sort((a, b) => {
      const da = a.p.accountId === defaultCover?.accountId ? 1 : 0;
      const db = b.p.accountId === defaultCover?.accountId ? 1 : 0;
      return db - da || b.n - a.n || a.first - b.first;
    })
    .map((e) => e.p);
}
