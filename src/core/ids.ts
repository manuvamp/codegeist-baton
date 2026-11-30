// Forgiving lookup of a WorkItem from the id an agent sends back. Pure.
// Items are "issue:PROJ-12", "page:12345" and "approval:PROJ-7". Models mangle them
// ("issue:page:12345", "PROJ-12", "12345", "ISSUE:proj-12"), and one bad id must not lose a save.
import type { WorkItem } from './types';

const KIND_PREFIX = /^(?:(issue|page|approval)\s*:\s*)+/i;
const ISSUE_KEY = /^[A-Za-z][A-Za-z0-9_]*-\d+$/;
const PAGE_ID = /^\d{1,20}$/;

const clean = (raw: unknown): string =>
  String(raw ?? '')
    .trim()
    .replace(/^[`"'“”‘’\s]+|[`"'“”‘’\s,.;]+$/g, '');

/**
 * Finds the item an id means: the exact id, the id with a repeated or wrong kind prefix, a bare
 * issue key, a bare page id, "page:<id>" or "approval:<KEY>". Undefined when nothing fits.
 */
export function findItemById<T extends Pick<WorkItem, 'id' | 'kind' | 'key' | 'pageId'>>(items: T[], raw: unknown): T | undefined {
  const id = clean(raw);
  if (!id) return undefined;

  const exact = items.find((i) => i.id === id) ?? items.find((i) => i.id.toLowerCase() === id.toLowerCase());
  if (exact) return exact;

  const prefix = KIND_PREFIX.exec(id);
  const kinds = prefix ? [...prefix[0].toLowerCase().matchAll(/(issue|page|approval)/g)].map((m) => m[1]) : [];
  const rest = clean(prefix ? id.slice(prefix[0].length) : id);
  const head = rest.split(':')[0]!.trim(); // "PROJ-7:3" (an approval's old id tail) means PROJ-7
  if (!head) return undefined;

  if (PAGE_ID.test(head)) {
    const page = items.find((i) => i.kind === 'page' && (i.pageId === head || i.id === `page:${head}`));
    if (page) return page;
  }
  if (ISSUE_KEY.test(head)) {
    const key = head.toUpperCase();
    const same = items.filter((i) => i.key === key);
    // "approval:PROJ-7" means the approval item; a bare key or "issue:" means the issue.
    const wantApproval = kinds[kinds.length - 1] === 'approval';
    return same.find((i) => (i.kind === 'approval') === wantApproval) ?? same[0];
  }
  return undefined;
}
