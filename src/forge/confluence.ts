// Typed Confluence Cloud REST helpers (v1 CQL search + v2 pages, comments, tasks, spaces).
// Confluence v2 endpoints accept granular scopes only (read:page:confluence etc.), CQL
// search takes the classic search:confluence. See manifest.yml and docs/research/forge-platform.md.
import { route } from '@forge/api';
import type { ISODate, Person } from '../core/types';
import type { RawPage } from '../core/raw';
import { excerpt } from '../core/adf';
import { call, isAuthError, mapLimit, type Actor } from './http';
import { bulkUsers } from './jira';

export interface CqlHit {
  id: string;
  title: string;
  spaceKey?: string;
  webui?: string;
  lastModified?: ISODate;
}

interface V2Version {
  number?: number;
  authorId?: string;
  createdAt?: ISODate;
}

export interface V2Page {
  id: string;
  title: string;
  spaceId?: string;
  ownerId?: string | null;
  authorId?: string;
  createdAt?: ISODate;
  version?: V2Version;
  body?: { storage?: { value?: string } };
  _links?: { webui?: string; base?: string };
}

interface V2Comment {
  id: string;
  status?: string;
  version?: V2Version;
  body?: { storage?: { value?: string } };
  resolutionStatus?: string;
}

export interface V2Task {
  id: string;
  pageId?: string;
  status?: string;
  body?: { storage?: { value?: string } };
  assignedTo?: string;
  dueAt?: ISODate;
}

/** Plain text of Confluence storage HTML (good enough for excerpts). */
export function storageToText(html: string | undefined): string {
  if (!html) return '';
  return html
    .replace(/<ri:user[^>]*\/>/g, '@someone')
    .replace(/<(br|\/p|\/li|\/h\d)[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

export function wikiUrl(siteUrl: string, webui?: string): string {
  if (!webui) return siteUrl + '/wiki';
  if (/^https?:/.test(webui)) return webui;
  return siteUrl.replace(/\/$/, '') + '/wiki' + webui;
}

/** GET /wiki/rest/api/search (CQL). Pages only. */
export async function cqlSearch(actor: Actor, cql: string, limit = 25): Promise<CqlHit[]> {
  const res = await call<{
    results?: { content?: { id: string; type?: string; title?: string; space?: { key?: string }; _links?: { webui?: string } }; title?: string; url?: string; lastModified?: string }[];
  }>(actor, 'confluence', route`/wiki/rest/api/search?cql=${cql}&limit=${limit}&expand=${'content.space'}`, 'Confluence search');
  return (res?.results ?? [])
    .filter((r) => r.content?.id && (r.content.type ?? 'page') === 'page')
    .map((r) => ({
      id: r.content!.id,
      title: r.content!.title ?? r.title ?? 'Untitled page',
      spaceKey: r.content!.space?.key,
      webui: r.content!._links?.webui ?? r.url,
      lastModified: r.lastModified,
    }));
}

export async function getPage(actor: Actor, id: string, withBody = false): Promise<V2Page> {
  return withBody
    ? call<V2Page>(actor, 'confluence', route`/wiki/api/v2/pages/${id}?body-format=${'storage'}`, 'Reading a Confluence page')
    : call<V2Page>(actor, 'confluence', route`/wiki/api/v2/pages/${id}`, 'Reading a Confluence page');
}

export async function pageVersions(actor: Actor, id: string, limit = 25): Promise<V2Version[]> {
  const res = await call<{ results?: V2Version[] }>(actor, 'confluence', route`/wiki/api/v2/pages/${id}/versions?limit=${limit}&sort=${'-modified-date'}`, 'Reading page history');
  return res?.results ?? [];
}

export async function footerComments(actor: Actor, id: string): Promise<V2Comment[]> {
  const res = await call<{ results?: V2Comment[] }>(
    actor,
    'confluence',
    route`/wiki/api/v2/pages/${id}/footer-comments?body-format=${'storage'}&status=${'current'}&limit=${50}`,
    'Reading page comments',
  );
  return res?.results ?? [];
}

export async function openInlineComments(actor: Actor, id: string): Promise<V2Comment[]> {
  const qs = new URLSearchParams([
    ['body-format', 'storage'],
    ['resolution-status', 'open'],
    ['resolution-status', 'reopened'],
    ['limit', '50'],
  ]);
  const res = await call<{ results?: V2Comment[] }>(actor, 'confluence', route`/wiki/api/v2/pages/${id}/inline-comments?${qs}`, 'Reading inline comments');
  return res?.results ?? [];
}

/** Incomplete tasks assigned to accountId (v2 /wiki/api/v2/tasks). */
export async function openTasksFor(actor: Actor, accountId: string, limit = 50): Promise<V2Task[]> {
  const res = await call<{ results?: V2Task[] }>(
    actor,
    'confluence',
    route`/wiki/api/v2/tasks?assigned-to=${accountId}&status=${'incomplete'}&body-format=${'storage'}&limit=${limit}`,
    'Reading Confluence tasks',
  );
  return res?.results ?? [];
}

/** POST /wiki/api/v2/pages with a storage-format body. */
export async function createPage(actor: Actor, input: { spaceId: string; title: string; storageHtml: string }): Promise<V2Page> {
  return call<V2Page>(actor, 'confluence', route`/wiki/api/v2/pages`, 'Creating the handover page', {
    method: 'POST',
    body: { spaceId: input.spaceId, status: 'current', title: input.title, body: { representation: 'storage', value: input.storageHtml } },
  });
}

/** Append storage HTML to the end of a page (reads the current version first). */
export async function appendToPage(actor: Actor, id: string, html: string, message = 'Updated by Baton'): Promise<void> {
  const page = await getPage(actor, id, true);
  const current = page.body?.storage?.value ?? '';
  await call(actor, 'confluence', route`/wiki/api/v2/pages/${id}`, 'Updating the handover page', {
    method: 'PUT',
    body: {
      id,
      status: 'current',
      title: page.title,
      body: { representation: 'storage', value: current + html },
      version: { number: (page.version?.number ?? 1) + 1, message },
    },
  });
}

export async function addFooterComment(actor: Actor, pageId: string, storageHtml: string): Promise<{ id: string }> {
  return call<{ id: string }>(actor, 'confluence', route`/wiki/api/v2/footer-comments`, 'Commenting on a page', {
    method: 'POST',
    body: { pageId, body: { representation: 'storage', value: storageHtml } },
  });
}

export async function deletePage(actor: Actor, id: string): Promise<void> {
  await call(actor, 'confluence', route`/wiki/api/v2/pages/${id}`, 'Deleting a page', { method: 'DELETE' });
}

/** Spaces where the caller may create pages (checked per space via /spaces/{id}/operations), max 25. */
export async function listCreatableSpaces(actor: Actor = 'user', max = 25): Promise<{ id: string; key: string; name: string; type?: string }[]> {
  const res = await call<{ results?: { id: string; key: string; name: string; type?: string }[] }>(
    actor,
    'confluence',
    route`/wiki/api/v2/spaces?status=${'current'}&limit=${50}&sort=${'name'}`,
    'Listing Confluence spaces',
  );
  const spaces = res?.results ?? [];
  const checks = await mapLimit(spaces, 6, async (s) => {
    try {
      const ops = await call<{ operations?: { operation?: string; targetType?: string }[] }>(
        actor,
        'confluence',
        route`/wiki/api/v2/spaces/${s.id}/operations`,
        'Checking space permissions',
      );
      return (ops?.operations ?? []).some((o) => o.operation === 'create' && o.targetType === 'page');
    } catch {
      return false;
    }
  });
  return spaces.filter((_, i) => checks[i]).slice(0, max).map((s) => ({ id: s.id, key: s.key, name: s.name, ...(s.type ? { type: s.type } : {}) }));
}

const DAY = 86_400_000;

/**
 * Turn a CQL hit plus v2 reads into a RawPage. `me` is the handover owner.
 * openFooterComments = current top-level footer comments by others in the last 30 days
 * (footer comments have no resolved state in Confluence); openInlineComments = open or reopened.
 */
export function normalizePage(input: {
  page: V2Page;
  hit?: CqlHit;
  versions: V2Version[];
  footer: V2Comment[];
  inline: V2Comment[];
  tasks: V2Task[];
  people: Map<string, Person>;
  meId: string;
  siteUrl: string;
  now: ISODate;
}): RawPage {
  const { page, versions, footer, inline, tasks, people, meId, now } = input;
  const nowMs = Date.parse(now);
  const person = (id?: string): Person | undefined => (id ? people.get(id) ?? { accountId: id, displayName: 'Someone' } : undefined);
  const recent: { person: Person; at: ISODate }[] = [];
  const seen = new Set<string>();
  for (const v of [...versions].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))) {
    if (!v.authorId || v.authorId === meId || seen.has(v.authorId) || !v.createdAt) continue;
    if (nowMs - Date.parse(v.createdAt) > 30 * DAY) continue;
    seen.add(v.authorId);
    recent.push({ person: person(v.authorId)!, at: v.createdAt });
  }
  const openFooter = footer.filter((c) => c.version?.authorId && c.version.authorId !== meId && c.version.createdAt && nowMs - Date.parse(c.version.createdAt) <= 30 * DAY);
  const openInline = inline;
  const comments = [...openFooter, ...openInline]
    .filter((c) => c.version?.createdAt)
    .sort((a, b) => (b.version!.createdAt ?? '').localeCompare(a.version!.createdAt ?? ''))
    .slice(0, 5)
    .map((c) => ({ by: person(c.version!.authorId)!, at: c.version!.createdAt!, excerpt: excerpt(storageToText(c.body?.storage?.value), 300) }))
    .filter((c) => c.by);
  const last = page.version;
  return {
    id: page.id,
    title: page.title,
    spaceKey: input.hit?.spaceKey,
    url: wikiUrl(input.siteUrl, page._links?.webui ?? input.hit?.webui),
    ownerId: page.ownerId ?? undefined,
    authorId: page.authorId,
    createdAt: page.createdAt,
    lastEditedBy: person(last?.authorId),
    lastEditedAt: last?.createdAt,
    recentEditors: recent,
    openFooterComments: openFooter.length,
    openInlineComments: openInline.length,
    comments,
    tasks: tasks.map((t) => ({ id: t.id, text: excerpt(storageToText(t.body?.storage?.value), 200) || 'Task', due: t.dueAt, assigneeId: t.assignedTo })),
  };
}

/** Read everything Baton needs about a set of pages and normalize them. Names come from Jira user bulk. */
export async function loadPages(
  actor: Actor,
  pageIds: string[],
  opts: { hits?: Map<string, CqlHit>; tasksByPage?: Map<string, V2Task[]>; meId: string; siteUrl: string; now: ISODate },
): Promise<RawPage[]> {
  const soft = <T>(p: Promise<T>, fallback: T): Promise<T> =>
    p.catch((e) => {
      if (isAuthError(e)) throw e;
      return fallback;
    });
  const results = await mapLimit(pageIds, 5, async (id) => {
    try {
      const [page, versions, footer, inline] = await Promise.all([
        getPage(actor, id),
        soft(pageVersions(actor, id), [] as V2Version[]),
        soft(footerComments(actor, id), [] as V2Comment[]),
        soft(openInlineComments(actor, id), [] as V2Comment[]),
      ]);
      return { page, versions, footer, inline };
    } catch (e) {
      if (isAuthError(e)) throw e;
      return null; // page deleted or hidden since the search: skip it
    }
  });
  const loaded = results.filter((r): r is NonNullable<typeof r> => r !== null);
  const ids = new Set<string>();
  for (const l of loaded) {
    [l.page.ownerId, l.page.authorId, l.page.version?.authorId].forEach((x) => x && ids.add(x));
    l.versions.forEach((v) => v.authorId && ids.add(v.authorId));
    [...l.footer, ...l.inline].forEach((c) => c.version?.authorId && ids.add(c.version.authorId));
  }
  let people = new Map<string, Person>();
  try {
    people = await bulkUsers(actor, [...ids]);
  } catch {
    /* names fall back to "Someone" */
  }
  return loaded.map((l) =>
    normalizePage({
      ...l,
      hit: opts.hits?.get(l.page.id),
      tasks: opts.tasksByPage?.get(l.page.id) ?? [],
      people,
      meId: opts.meId,
      siteUrl: opts.siteUrl,
      now: opts.now,
    }),
  );
}
