// Shared REST plumbing for the Forge layer: who calls (user or app), JSON parsing,
// and plain-words errors that always include the HTTP status.
import api, { type Route } from '@forge/api';

export type Actor = 'user' | 'app';
export type Product = 'jira' | 'confluence';

/** A REST call that came back with a non-2xx status. */
export class RestError extends Error {
  readonly status: number;
  readonly product: Product;
  constructor(message: string, status: number, product: Product) {
    super(message);
    this.name = 'RestError';
    this.status = status;
    this.product = product;
  }
}

/**
 * True when the user has not yet granted Baton access (asUser without consent).
 * @forge/api throws an error named NEEDS_AUTHENTICATION_ERR; resolvers must let it
 * propagate so the platform shows the consent screen.
 */
export function isAuthError(err: unknown): boolean {
  const e = err as { name?: string; status?: number } | null;
  return !!e && (e.name === 'NEEDS_AUTHENTICATION_ERR' || (e.name !== 'RestError' && e.status === 401));
}

function requester(actor: Actor) {
  return actor === 'user' ? api.asUser() : api.asApp();
}

/** Pull a short human message out of a Jira or Confluence error body. */
function errorText(body: string): string {
  if (!body) return '';
  try {
    const j = JSON.parse(body) as Record<string, unknown>;
    const parts: string[] = [];
    if (Array.isArray(j.errorMessages)) parts.push(...(j.errorMessages as string[]));
    if (j.errors && typeof j.errors === 'object' && !Array.isArray(j.errors)) parts.push(...Object.values(j.errors as Record<string, string>));
    if (Array.isArray(j.errors)) for (const e of j.errors as { title?: string; detail?: string }[]) parts.push(e.title || e.detail || '');
    if (typeof j.message === 'string') parts.push(j.message);
    const text = parts.filter(Boolean).join(' ');
    if (text) return text.slice(0, 300);
  } catch {
    /* not JSON */
  }
  return body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
}

/**
 * Call Jira or Confluence and return parsed JSON (undefined for empty bodies).
 * Throws RestError with "<what> failed (HTTP <status>): <detail>" on non-2xx.
 */
export async function call<T>(actor: Actor, product: Product, url: Route, what: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const r = requester(actor);
  const headers: Record<string, string> = { Accept: 'application/json' };
  const opts: { method?: string; headers: Record<string, string>; body?: string } = { method: init?.method ?? 'GET', headers };
  if (init?.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    opts.body = typeof init.body === 'string' ? init.body : JSON.stringify(init.body);
  }
  const res = product === 'jira' ? await r.requestJira(url, opts) : await r.requestConfluence(url, opts);
  if (!res.ok) {
    let body = '';
    try {
      body = await res.text();
    } catch {
      /* ignore */
    }
    const detail = errorText(body);
    throw new RestError(`${what} failed (HTTP ${res.status})${detail ? ': ' + detail : ''}`, res.status, product);
  }
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  if (!text) return undefined as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as unknown as T;
  }
}

/** Run fn over items with at most `limit` in flight; results keep input order. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export function todayUTC(d: Date = new Date()): string {
  return d.toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const d = new Date(date + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
