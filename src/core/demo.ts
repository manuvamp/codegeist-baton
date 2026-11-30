// Baton's demo comments. They are posted by the app "on behalf of" a seeded colleague:
//   "Demo: (on behalf of Ryan Lee) @Manu Vamp Can you confirm the date?"
// Readers (facts, ledger, recap, agent text) show them as "Ryan Lee (demo): Can you confirm the date?".
// Pure.
import type { AdfNode } from './raw';
import type { Person } from './types';

const ON_BEHALF = /^\s*Demo: \(on behalf of ([^)]{1,100})\)\s*/;

const cap = (s: string): string => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** "Ryan Lee" from a demo comment's text, else undefined. */
export function demoWho(text: string | undefined | null): string | undefined {
  const m = text ? ON_BEHALF.exec(text) : null;
  const who = m?.[1]?.trim();
  return who || undefined;
}

/** "Ryan Lee (demo)". A generic "a colleague" becomes "A colleague (demo)". */
export function demoLabel(who: string): string {
  return `${cap(who.trim())} (demo)`;
}

/** Label Baton puts on every demo issue. */
export const DEMO_LABEL = 'baton-demo';

/** The label of the generic demo actor, as demoLabel writes it when the comment is "on behalf of a colleague". */
const GENERIC_ACTOR = /^A colleague \(demo\)/;

/** A generic actor ("A colleague (demo)") written inside a sentence: "a colleague (demo)". Named actors are untouched. */
export function midSentence(name: string): string {
  return GENERIC_ACTOR.test(name) ? `a${name.slice(1)}` : name;
}

export const isGenericActor = (name: string | undefined): boolean => !!name && GENERIC_ACTOR.test(name);

/** Texts of the mention nodes that point at one account ("@Manu Vamp"). */
export function mentionTexts(body: AdfNode | string | null | undefined, accountId: string): string[] {
  const out: string[] = [];
  if (!body || typeof body === 'string') return out;
  const walk = (n: AdfNode): void => {
    if (n.type === 'mention' && n.attrs?.id === accountId && typeof n.attrs?.text === 'string') out.push(n.attrs.text as string);
    n.content?.forEach(walk);
  };
  walk(body);
  return out;
}

/** Every way the owner can be written after an "@": full name, first name and the mention's own text. */
export function ownerNameVariants(owner: { displayName?: string } | undefined, extra: string[] = []): string[] {
  const names = new Set<string>();
  for (const raw of [owner?.displayName, owner?.displayName?.split(/\s+/)[0], ...extra]) {
    const n = (raw ?? '').trim().replace(/^@/, '');
    if (n) names.add(n);
  }
  return [...names];
}

/**
 * Splits a demo comment into who it was written for and its body, with the prefix and the leading
 * "@Owner" mention removed. Undefined when the text is not a demo comment.
 */
export function parseDemoComment(text: string, ownerNames: string[] = []): { who: string; body: string } | undefined {
  const m = ON_BEHALF.exec(text);
  const who = m?.[1]?.trim();
  if (!m || !who) return undefined;
  let body = text.slice(m[0].length).trim();
  const names = ownerNames.map((n) => n.trim().replace(/^@/, '')).filter(Boolean).sort((a, b) => b.length - a.length);
  let changed = true;
  while (changed) {
    changed = false;
    for (const n of names) {
      const at = '@' + n;
      if (body.toLowerCase().startsWith(at.toLowerCase()) && !/[\p{L}\p{N}]/u.test(body.charAt(at.length))) {
        body = body.slice(at.length).replace(/^[\s,:;.\-–]+/, '');
        changed = true;
      }
    }
  }
  return { who, body: cap(body) };
}

/**
 * How a comment reads to people: a Baton demo comment from the app becomes the colleague it speaks for,
 * marked (demo), without the prefix. Anything else is untouched.
 */
export function viewComment(
  author: { displayName?: string; accountType?: string } | undefined | null,
  text: string,
  ownerNames: string[] = [],
): { name: string; text: string; demo: boolean } {
  const demo = author?.accountType === 'app' ? parseDemoComment(text, ownerNames) : undefined;
  return demo ? { name: demoLabel(demo.who), text: demo.body, demo: true } : { name: author?.displayName ?? '', text, demo: false };
}

/** The person a simulated change is credited to: the item's cover (or a stand-in colleague), marked (demo). */
export const DEMO_ID_PREFIX = 'demo:';

export function demoPerson(p: Person | undefined, fallback = 'a colleague'): Person {
  return { accountId: p ? `${DEMO_ID_PREFIX}${p.accountId}` : `${DEMO_ID_PREFIX}colleague`, displayName: demoLabel(p?.displayName?.trim() || fallback) };
}

export const isDemoPerson = (p: Person | undefined): boolean => !!p && /\(demo\)$/.test(p.displayName ?? '');
