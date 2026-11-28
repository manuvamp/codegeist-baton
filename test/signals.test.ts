import { describe, expect, it } from 'vitest';
import { fmtDate, isWaitingOnOwner, issueSignals, pageSignals, scoreRisk, toPerson } from '../src/core/signals';
import type { Signal } from '../src/core/types';
import { adf, arjun, comment, ctx, issue, leaving, lee, manu, page, person, priya } from './fixtures/gather/factory';

const OWNER = manu.accountId;
const types = (s: Signal[]) => s.map((x) => x.type);
const one = (s: Signal[], type: Signal['type']) => s.find((x) => x.type === type);

describe('fmtDate', () => {
  it('formats as "Dec 23" in UTC; fmtDate is the same function as formatDate (see dates.test.ts)', () => {
    expect(fmtDate('2026-12-23', '2026-12-16')).toBe('Dec 23');
    expect(fmtDate('2027-01-02', '2026-12-16')).toBe('Jan 2'); // across New Year, but only 17 days away
    expect(fmtDate('2027-07-01', '2026-12-16')).toBe('Jul 1, 2027');
    expect(fmtDate('2026-12-18T23:30:00.000-0800', '2026-12-16')).toBe('Dec 19');
    expect(fmtDate('2026-12-14T10:15:00.000+0000', '2026-12-16')).toBe('Dec 14');
  });
});

describe('toPerson', () => {
  it('maps a Jira user and keeps the avatar when there is one', () => {
    expect(toPerson(priya)).toEqual({ accountId: 'u-priya', displayName: 'Priya Shah', avatarUrl: 'https://avatar.example/u-priya.png' });
    expect(toPerson({ accountId: 'x', displayName: 'X' })).toEqual({ accountId: 'x', displayName: 'X' });
  });
  it('returns undefined for null and undefined', () => {
    expect(toPerson(null)).toBeUndefined();
    expect(toPerson(undefined)).toBeUndefined();
  });
});

describe('isWaitingOnOwner', () => {
  it('names the colleague of a Baton demo comment (posted by the app), marked (demo)', () => {
    const app = { accountId: 'app-1', displayName: 'Baton', accountType: 'app' };
    const i = issue('A-1', {}, [comment(app as any, '2026-12-14T10:15:00.000Z', adf('Demo: (on behalf of Ryan Lee) ', manu, ' can you confirm?'))]);
    const r = isWaitingOnOwner(i, OWNER);
    expect(r.waiting).toBe(true);
    expect(r.question?.by.displayName).toBe('Ryan Lee (demo)');
  });

  it('is not waiting when the issue has no comments', () => {
    expect(isWaitingOnOwner(issue('A-1'), OWNER)).toEqual({ waiting: false });
  });

  it('is not waiting when the owner wrote the latest comment', () => {
    const i = issue('A-1', {}, [
      comment(arjun, '2026-12-10T10:00:00.000Z', adf(manu, ' can you check this?')),
      comment(manu, '2026-12-11T10:00:00.000Z', 'Checked, all good?'),
    ]);
    expect(isWaitingOnOwner(i, OWNER).waiting).toBe(false);
  });

  it('is waiting on an ADF mention of the owner, with the question details', () => {
    const i = issue('A-1', {}, [comment(arjun, '2026-12-14T10:15:00.000Z', adf(manu, ', can you confirm the retry limit?'))]);
    const r = isWaitingOnOwner(i, OWNER);
    expect(r.waiting).toBe(true);
    expect(r.question).toEqual({
      by: toPerson(arjun),
      at: '2026-12-14T10:15:00.000Z',
      excerpt: '@Manu Parasuraman, can you confirm the retry limit?',
    });
  });

  it('is waiting on a [~accountid:...] mention in wiki text, and shows the name instead of the markup', () => {
    const i = issue('A-1', {}, [
      comment(manu, '2026-12-01T10:00:00.000Z', 'Started.'),
      { id: 'w1', author: priya, created: '2026-12-15T14:40:00.000Z', body: '[~accountid:u-manu] please review the docs section' },
    ]);
    const r = isWaitingOnOwner(i, OWNER);
    expect(r.waiting).toBe(true);
    expect(r.question?.excerpt).toBe('@Manu Parasuraman please review the docs section');
  });

  it('is not waiting when the owner replied after the mention', () => {
    const i = issue('A-1', {}, [
      comment(arjun, '2026-12-10T10:00:00.000Z', adf(manu, ' ping')),
      comment(manu, '2026-12-11T10:00:00.000Z', 'On it'),
    ]);
    expect(isWaitingOnOwner(i, OWNER).waiting).toBe(false);
  });

  it('uses comment dates, not array order, to find the latest comment', () => {
    const i = issue('A-1', {}, [
      comment(manu, '2026-12-12T10:00:00.000Z', 'Answered'),
      comment(arjun, '2026-12-10T10:00:00.000Z', adf(manu, ' ping')),
    ]);
    expect(isWaitingOnOwner(i, OWNER).waiting).toBe(false);
  });

  it('treats a question mark as a question to the owner when the owner is the assignee', () => {
    const i = issue('A-1', { assignee: manu, reporter: lee }, [comment(arjun, '2026-12-14T10:00:00.000Z', 'Is the API change final?')]);
    expect(isWaitingOnOwner(i, OWNER).waiting).toBe(true);
  });

  it('treats a question mark as a question to the owner when the owner is the reporter', () => {
    const i = issue('A-1', { assignee: priya, reporter: manu }, [comment(priya, '2026-12-14T10:00:00.000Z', 'Is the refund approved on your side?')]);
    expect(isWaitingOnOwner(i, OWNER).waiting).toBe(true);
  });

  it('ignores a question mark when the owner is neither assignee nor reporter', () => {
    const i = issue('A-1', { assignee: priya, reporter: lee }, [comment(arjun, '2026-12-14T10:00:00.000Z', 'Is this the right fix?')]);
    expect(isWaitingOnOwner(i, OWNER).waiting).toBe(false);
  });

  it('ignores a question mark that is not the end of a sentence (a URL query)', () => {
    const i = issue('A-1', {}, [comment(arjun, '2026-12-14T10:00:00.000Z', 'See https://acme.example/report?id=5 for details.')]);
    expect(isWaitingOnOwner(i, OWNER).waiting).toBe(false);
  });

  it('does not count a statement without a question or a mention', () => {
    const i = issue('A-1', {}, [comment(arjun, '2026-12-14T10:00:00.000Z', 'Pushed the fix.')]);
    expect(isWaitingOnOwner(i, OWNER).waiting).toBe(false);
  });

  it('does not count a mention of someone else', () => {
    const i = issue('A-1', { assignee: priya, reporter: lee }, [comment(arjun, '2026-12-14T10:00:00.000Z', adf(priya, ' please look at this'))]);
    expect(isWaitingOnOwner(i, OWNER).waiting).toBe(false);
  });
});

describe('issueSignals: due dates', () => {
  it('flags an overdue issue', () => {
    const s = issueSignals(issue('A-1', { duedate: '2026-12-15' }), ctx);
    expect(one(s, 'overdue')).toMatchObject({ points: 30, reason: 'Overdue since Dec 15', at: '2026-12-15' });
    expect(types(s)).not.toContain('due_while_away');
  });

  it('flags an issue due while away, and includes the first and last day of the leave', () => {
    expect(one(issueSignals(issue('A-1', { duedate: '2026-12-27' }), ctx), 'due_while_away')).toMatchObject({
      points: 25,
      reason: 'Due Dec 27, while you are away',
    });
    expect(types(issueSignals(issue('A-1', { duedate: '2026-12-23' }), ctx))).toContain('due_while_away');
    const last = one(issueSignals(issue('A-1', { duedate: '2027-01-04' }), ctx), 'due_while_away');
    expect(last?.reason).toBe('Due Jan 4, while you are away');
  });

  it('flags an issue due within 7 days before the leave as due soon', () => {
    expect(one(issueSignals(issue('A-1', { duedate: '2026-12-21' }), ctx), 'due_soon')).toMatchObject({
      points: 15,
      reason: 'Due Dec 21, before you go',
    });
    expect(types(issueSignals(issue('A-1', { duedate: '2026-12-16' }), ctx))).toContain('due_soon'); // today, 7 days before
  });

  it('gives no due signal when due before the leave but more than 7 days earlier', () => {
    const early = { ...ctx, start: '2027-01-20', end: '2027-02-01' };
    expect(types(issueSignals(issue('A-1', { duedate: '2026-12-20' }), early))).toEqual([]);
  });

  it('gives no due signal for an issue due after the leave ends or with no due date', () => {
    expect(types(issueSignals(issue('A-1', { duedate: '2027-01-05' }), ctx))).toEqual([]);
    expect(types(issueSignals(issue('A-1'), ctx))).toEqual([]);
    expect(types(issueSignals(issue('A-1', { duedate: null }), ctx))).toEqual([]);
  });

  it('for "leaving" (no end date) counts everything after the start as away', () => {
    const near = one(issueSignals(issue('A-1', { duedate: '2026-12-30' }), leaving), 'due_while_away');
    expect(near?.reason).toBe('Due Dec 30, after you leave');
    expect(types(issueSignals(issue('A-1', { duedate: '2027-06-01' }), leaving))).toContain('due_while_away');
    expect(types(issueSignals(issue('A-1', { duedate: '2026-12-21' }), leaving))).toContain('due_soon');
  });

  it('does not give due signals to a done issue', () => {
    const done = issue('A-1', { duedate: '2026-12-01', status: { name: 'Done', statusCategory: { key: 'done' } } });
    expect(types(issueSignals(done, ctx))).toEqual([]);
  });
});

describe('issueSignals: priority, links, progress, staleness, approvals', () => {
  it.each([
    ['Highest', 20],
    ['Blocker', 20],
    ['Critical', 20],
    ['High', 10],
    ['highest', 20],
  ])('priority %s gives %i points', (name, points) => {
    const s = one(issueSignals(issue('A-1', { priority: { name } }), ctx), 'high_priority');
    expect(s?.points).toBe(points);
    expect(s?.reason).toBe(`${name} priority`);
  });

  it.each(['Medium', 'Low', 'Lowest'])('priority %s gives no signal', (name) => {
    expect(types(issueSignals(issue('A-1', { priority: { name } }), ctx))).toEqual([]);
  });

  const blocksLink = (key: string, cat: string) => ({
    type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
    outwardIssue: { key, fields: { summary: 'S', status: { statusCategory: { key: cat } } } },
  });

  it('flags a "blocks" link to an unresolved issue', () => {
    const s = one(issueSignals(issue('A-1', { issuelinks: [blocksLink('PROJ-9', 'indeterminate')] }), ctx), 'blocking_others');
    expect(s).toMatchObject({ points: 15, reason: 'Blocks PROJ-9' });
  });

  it('ignores a "blocks" link to a resolved issue', () => {
    expect(types(issueSignals(issue('A-1', { issuelinks: [blocksLink('PROJ-9', 'done')] }), ctx))).not.toContain('blocking_others');
  });

  it('ignores inward links ("is blocked by") and other link types', () => {
    const inward = { type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' }, inwardIssue: { key: 'PROJ-2', fields: { status: { statusCategory: { key: 'new' } } } } };
    const relates = { type: { name: 'Relates', inward: 'relates to', outward: 'relates to' }, outwardIssue: { key: 'PROJ-3', fields: { status: { statusCategory: { key: 'new' } } } } };
    expect(types(issueSignals(issue('A-1', { issuelinks: [inward, relates] }), ctx))).toEqual([]);
  });

  it('lists several blocked issues in one reason, once', () => {
    const links = ['PROJ-9', 'PROJ-10', 'PROJ-11', 'PROJ-12'].map((k) => blocksLink(k, 'new'));
    const s = issueSignals(issue('A-1', { issuelinks: links }), ctx).filter((x) => x.type === 'blocking_others');
    expect(s).toHaveLength(1);
    expect(s[0].reason).toBe('Blocks PROJ-9, PROJ-10, PROJ-11 and 1 more');
    const two = issueSignals(issue('A-1', { issuelinks: [blocksLink('PROJ-9', 'new'), blocksLink('PROJ-10', 'new')] }), ctx);
    expect(one(two, 'blocking_others')?.reason).toBe('Blocks PROJ-9 and PROJ-10');
  });

  it('flags an issue in progress', () => {
    const s = issueSignals(issue('A-1', { status: { name: 'In Review', statusCategory: { key: 'indeterminate' } } }), ctx);
    expect(one(s, 'in_progress')).toMatchObject({ points: 10, reason: 'In progress' });
  });

  it('flags an issue quiet for 30 or more days, but not 29', () => {
    const at30 = one(issueSignals(issue('A-1', { updated: '2026-11-16T09:00:00.000Z' }), ctx), 'stale');
    expect(at30).toMatchObject({ points: -10, reason: 'Quiet for 30 days' });
    expect(types(issueSignals(issue('A-1', { updated: '2026-11-17T09:00:00.000Z' }), ctx))).not.toContain('stale');
    expect(one(issueSignals(issue('A-1', { updated: '2026-11-05T09:00:00.000Z' }), ctx), 'stale')?.reason).toBe('Quiet for 41 days');
  });

  it('adds approval_pending only when asked', () => {
    expect(one(issueSignals(issue('A-1'), ctx, { approvalPending: true }), 'approval_pending')).toMatchObject({
      points: 25,
      reason: 'Your approval is pending',
    });
    expect(types(issueSignals(issue('A-1'), ctx))).not.toContain('approval_pending');
    expect(types(issueSignals(issue('A-1'), ctx, { approvalPending: false }))).not.toContain('approval_pending');
  });

  it('adds waiting_on_you with the asker and the date', () => {
    const i = issue('A-1', {}, [comment(arjun, '2026-12-18T10:00:00.000Z', adf(manu, ' ping'))]);
    expect(one(issueSignals(i, ctx), 'waiting_on_you')).toMatchObject({
      points: 30,
      reason: 'Arjun Mehta asked you something on Dec 18',
    });
  });

  it('keeps every reason short and plain', () => {
    const i = issue(
      'A-1',
      { priority: { name: 'Highest' }, duedate: '2026-12-10', status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } } },
      [comment(arjun, '2026-12-14T10:00:00.000Z', adf(manu, ' ping'))],
    );
    for (const s of issueSignals(i, ctx, { approvalPending: true })) expect(s.reason.length).toBeLessThan(140);
  });
});

describe('pageSignals', () => {
  it('counts footer and inline comments together', () => {
    const s = pageSignals(page('1', { openFooterComments: 2, openInlineComments: 1 }), ctx);
    expect(one(s, 'page_open_comments')).toMatchObject({ points: 10, reason: '3 open comments on your page' });
    expect(one(pageSignals(page('1', { openInlineComments: 1 }), ctx), 'page_open_comments')?.reason).toBe('1 open comment on your page');
  });

  it('flags an edit by someone else in the last 14 days, naming the newest editor', () => {
    const p = page('1', {
      lastEditedBy: person(lee),
      lastEditedAt: '2026-12-14T15:00:00.000Z',
      recentEditors: [
        { person: person(lee), at: '2026-12-14T15:00:00.000Z' },
        { person: person(priya), at: '2026-12-09T11:00:00.000Z' },
      ],
    });
    expect(one(pageSignals(p, ctx), 'page_recent_edits')).toMatchObject({ points: 5, reason: 'Edited by Lee Wong on Dec 14' });
  });

  it('ignores the owner\'s own edits and edits older than 14 days', () => {
    const own = page('1', { lastEditedBy: person(manu), lastEditedAt: '2026-12-15T10:00:00.000Z' });
    expect(pageSignals(own, ctx)).toEqual([]);
    const old = page('1', { lastEditedBy: person(lee), lastEditedAt: '2026-12-01T10:00:00.000Z', recentEditors: [{ person: person(lee), at: '2026-12-01T10:00:00.000Z' }] });
    expect(pageSignals(old, ctx)).toEqual([]);
  });

  it('flags an edit exactly 14 days ago, and not one a day earlier', () => {
    const at14 = page('1', { recentEditors: [{ person: person(lee), at: '2026-12-02T09:00:00.000Z' }] });
    expect(types(pageSignals(at14, ctx))).toEqual(['page_recent_edits']);
    const at15 = page('1', { recentEditors: [{ person: person(lee), at: '2026-12-01T08:59:00.000Z' }] });
    expect(pageSignals(at15, ctx)).toEqual([]);
  });
});

describe('scoreRisk', () => {
  const sig = (points: number): Signal => ({ type: 'overdue', points, reason: 'x' });
  it('sums points and maps the levels at 25 and 50', () => {
    expect(scoreRisk([sig(24)])).toEqual({ score: 24, level: 'low' });
    expect(scoreRisk([sig(25)])).toEqual({ score: 25, level: 'medium' });
    expect(scoreRisk([sig(49)])).toEqual({ score: 49, level: 'medium' });
    expect(scoreRisk([sig(30), sig(20)])).toEqual({ score: 50, level: 'high' });
  });
  it('never goes below zero', () => {
    expect(scoreRisk([sig(-10)])).toEqual({ score: 0, level: 'low' });
    expect(scoreRisk([])).toEqual({ score: 0, level: 'low' });
  });
});
