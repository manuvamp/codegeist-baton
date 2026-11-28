// ADF helpers shared by core modules. Pure.
import type { AdfNode } from './raw';

/** Plain text of an ADF doc (or pass-through string). Mentions become "@Name". */
export function adfToText(body: AdfNode | string | null | undefined): string {
  if (body == null) return '';
  if (typeof body === 'string') return body;
  const out: string[] = [];
  const walk = (n: AdfNode): void => {
    if (n.type === 'text' && n.text) out.push(n.text);
    else if (n.type === 'mention') out.push(String(n.attrs?.text ?? '@someone'));
    else if (n.type === 'hardBreak') out.push('\n');
    else if (n.type === 'emoji') out.push(String(n.attrs?.text ?? n.attrs?.shortName ?? ''));
    n.content?.forEach(walk);
    if (['paragraph', 'heading', 'listItem', 'blockquote', 'codeBlock'].includes(n.type)) out.push('\n');
  };
  walk(body);
  return out.join('').replace(/\n{3,}/g, '\n\n').trim();
}

/** Account IDs mentioned in an ADF doc, or in wiki-markup text as [~accountid:ID]. */
export function adfMentions(body: AdfNode | string | null | undefined): string[] {
  if (body == null) return [];
  const ids = new Set<string>();
  if (typeof body === 'string') {
    for (const m of body.matchAll(/\[~accountid:([^\]]+)\]/g)) ids.add(m[1]);
    return [...ids];
  }
  const walk = (n: AdfNode): void => {
    if (n.type === 'mention' && typeof n.attrs?.id === 'string') ids.add(n.attrs.id as string);
    if (n.type === 'text' && n.text) for (const m of n.text.matchAll(/\[~accountid:([^\]]+)\]/g)) ids.add(m[1]);
    n.content?.forEach(walk);
  };
  walk(body);
  return [...ids];
}

/** Shorten to max chars at a word boundary, with an ellipsis. */
export function excerpt(text: string, max = 300): string {
  const t = text.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const sp = cut.lastIndexOf(' ');
  return (sp > max * 0.6 ? cut.slice(0, sp) : cut).trimEnd() + '…';
}

// Builders for ADF output (comments written by Baton).
export type AdfDoc = { type: 'doc'; version: 1; content: AdfNode[] };
export const doc = (...content: AdfNode[]): AdfDoc => ({ type: 'doc', version: 1, content });
export const p = (...content: AdfNode[]): AdfNode => ({ type: 'paragraph', content });
export const t = (text: string, marks?: AdfNode['marks']): AdfNode => (marks ? { type: 'text', text, marks } : { type: 'text', text });
export const strong = (text: string): AdfNode => t(text, [{ type: 'strong' }]);
export const link = (text: string, href: string): AdfNode => t(text, [{ type: 'link', attrs: { href } }]);
export const mention = (accountId: string, name: string): AdfNode => ({ type: 'mention', attrs: { id: accountId, text: '@' + name } });
export const bullets = (...items: AdfNode[][]): AdfNode => ({
  type: 'bulletList',
  content: items.map((c) => ({ type: 'listItem', content: [p(...c)] })),
});
