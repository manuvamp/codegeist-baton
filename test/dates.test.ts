import { describe, expect, it } from 'vitest';
import { dateOnly, daysBetween, fmtDate, formatDate, formatRange, toMs } from '../src/core/dates';
import * as render from '../src/core/render';
import * as signals from '../src/core/signals';

describe('dates.ts is the single home', () => {
  it('is re-exported unchanged by signals.ts and render.ts', () => {
    expect(signals.fmtDate).toBe(formatDate);
    expect(fmtDate).toBe(formatDate);
    expect(signals.toMs).toBe(toMs);
    expect(signals.dateOnly).toBe(dateOnly);
    expect(signals.daysBetween).toBe(daysBetween);
    expect(render.formatDate).toBe(formatDate);
    expect(render.formatRange).toBe(formatRange);
  });
});

describe('formatDate: the year only when more than 180 days from today', () => {
  it('180 days is still short; 181 adds the year (future)', () => {
    // 2026-12-30 + 179 = 2027-06-27, + 180 = 2027-06-28, + 181 = 2027-06-29
    expect(formatDate('2027-06-27', '2026-12-30')).toBe('Jun 27');
    expect(formatDate('2027-06-28', '2026-12-30')).toBe('Jun 28');
    expect(formatDate('2027-06-29', '2026-12-30')).toBe('Jun 29, 2027');
  });

  it('works the same way into the past', () => {
    // 2027-01-05 - 179 = 2026-07-10, - 180 = 2026-07-09, - 181 = 2026-07-08
    expect(formatDate('2026-07-10', '2027-01-05')).toBe('Jul 10');
    expect(formatDate('2026-07-09', '2027-01-05')).toBe('Jul 9');
    expect(formatDate('2026-07-08', '2027-01-05')).toBe('Jul 8, 2026');
  });

  it('a recap made just after New Year does not add the year for late December', () => {
    expect(formatDate('2026-12-30', '2027-01-05')).toBe('Dec 30');
    expect(formatDate('2027-01-04', '2026-12-20')).toBe('Jan 4');
  });

  it('ignores the time of day, takes Jira offsets, and never adds a year without today', () => {
    expect(formatDate('2027-06-29T00:10:00.000+0000', '2026-12-30T23:50:00.000Z')).toBe('Jun 29, 2027');
    expect(formatDate('2027-06-28T23:59:00.000Z', '2026-12-30T00:00:00.000Z')).toBe('Jun 28');
    expect(formatDate('2030-01-01')).toBe('Jan 1');
    expect(formatDate('2030-01-01', 'garbage')).toBe('Jan 1');
    expect(formatDate('not a date', '2026-12-30')).toBe('not a date');
  });

  it('formats ranges with the same rule', () => {
    expect(formatRange('2026-12-23', '2027-01-04', '2027-01-02')).toBe('Dec 23 to Jan 4');
    expect(formatRange('2026-12-23', '2027-08-01', '2026-12-20')).toBe('Dec 23 to Aug 1, 2027');
    expect(formatRange('2026-12-23', undefined)).toBe('from Dec 23');
  });
});

describe('helpers', () => {
  it('toMs, dateOnly and daysBetween', () => {
    expect(toMs('2026-12-23T10:00:00.000+0000')).toBe(Date.parse('2026-12-23T10:00:00.000Z'));
    expect(dateOnly('2026-12-18T23:30:00.000-0800')).toBe('2026-12-19');
    expect(daysBetween('2026-12-23', '2027-01-04')).toBe(12);
    expect(daysBetween('2027-01-04', '2026-12-23')).toBe(-12);
  });
});

describe('formatRange on one day', () => {
  it('says the day once', () => {
    expect(formatRange('2026-11-28', '2026-11-28', '2026-11-28')).toBe('Nov 28');
  });
});
