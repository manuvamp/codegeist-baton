// The one home for date helpers. Pure: no Date.now(); `today` always comes from the caller.
import type { ISODate } from './types';

const DAY = 86_400_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** A date further than this many days from `today` (either direction) is shown with its year. */
export const YEAR_THRESHOLD_DAYS = 180;

/** Milliseconds for a date or timestamp. Accepts Jira's "+0000" offsets. NaN when unparseable. */
export function toMs(s: ISODate): number {
  const fixed = s.includes('T') ? s.replace(/([+-]\d{2})(\d{2})$/, '$1:$2') : s;
  return Date.parse(fixed);
}

/** "2026-12-23" (UTC) for a date or timestamp. */
export function dateOnly(s: ISODate): string {
  const ms = toMs(s);
  return Number.isNaN(ms) ? s.slice(0, 10) : new Date(ms).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (negative if `to` is earlier). */
export function daysBetween(from: ISODate, to: ISODate): number {
  return Math.floor((toMs(to) - toMs(from)) / DAY);
}

/**
 * "Dec 23" (UTC, English). The year is added ("Jan 4, 2027") only when the date is more than
 * 180 days away from `today`, in either direction. Without `today` the year is never shown.
 * An unparseable input is returned as it came.
 */
export function formatDate(d: ISODate, today?: ISODate): string {
  const ms = toMs(d);
  if (Number.isNaN(ms)) return d;
  const date = new Date(ms);
  const s = `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
  const todayMs = today ? toMs(today) : NaN;
  if (Number.isNaN(todayMs)) return s;
  // Compare calendar days (UTC) so the time of day never tips the boundary.
  const away = Math.abs(daysBetween(dateOnly(d), dateOnly(today as ISODate)));
  return away > YEAR_THRESHOLD_DAYS ? `${s}, ${date.getUTCFullYear()}` : s;
}

/** Alias of `formatDate`, kept for the modules that imported it from signals.ts. */
export const fmtDate = formatDate;

/** "Dec 23 to Jan 4" | "from Dec 23" */
export function formatRange(start: ISODate, end: ISODate | undefined, today?: ISODate): string {
  if (end && dateOnly(end) === dateOnly(start)) return formatDate(start, today); // a same-day period: "Nov 28"
  return end ? `${formatDate(start, today)} to ${formatDate(end, today)}` : `from ${formatDate(start, today)}`;
}
