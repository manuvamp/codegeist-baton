import type { ISODate, Person, Reason } from '../../../src/core/types';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parse(d: ISODate): Date {
  return new Date(d.length === 10 ? `${d}T00:00:00Z` : d);
}

/** "Dec 23", with the year only when it differs from today's. */
export function fmtDate(d: ISODate | undefined, today?: ISODate): string {
  if (!d) return '';
  const x = parse(d);
  if (isNaN(x.getTime())) return d;
  const base = `${MONTHS[x.getUTCMonth()]} ${x.getUTCDate()}`;
  if (today && today.slice(0, 4) !== String(x.getUTCFullYear())) return `${base}, ${x.getUTCFullYear()}`;
  return base;
}

export function fmtRange(start: ISODate, end: ISODate | undefined, today?: ISODate): string {
  if (end && end.slice(0, 10) === start.slice(0, 10)) return fmtDate(start, today);
  return end ? `${fmtDate(start, today)} to ${fmtDate(end, today)}` : `from ${fmtDate(start, today)}`;
}

export function firstName(p?: Person | null): string {
  return p?.displayName?.split(' ')[0] || 'someone';
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]!.toUpperCase())
    .join('');
}

export const REASON_LABEL: Record<Reason, string> = {
  leave: 'On leave',
  role_change: 'Changing role',
  leaving: 'Leaving',
};

/** "Ryan", "Ryan and Kevin", "Ryan, Kevin and Max". */
export function joinNames(names: string[]): string {
  return names.length <= 2 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export function plural(n: number, one: string, many?: string): string {
  return `${n} ${n === 1 ? one : many ?? one + 's'}`;
}

export const NUM_WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];
export function numWord(n: number): string {
  return NUM_WORDS[n] ?? String(n);
}

export function addDays(d: ISODate, days: number): ISODate {
  const x = parse(d);
  x.setUTCDate(x.getUTCDate() + days);
  return x.toISOString().slice(0, 10);
}
