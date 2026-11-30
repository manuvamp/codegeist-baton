import { describe, expect, it } from 'vitest';
import { looksLikeBot, suggestIssueCovers, suggestPageCovers } from '../src/core/cover';
import { arjun, bot, change, comment, ctx, history, issue, lee, manu, noDefault, page, person, priya, sam } from './fixtures/gather/factory';

const ids = (c: { person: { accountId: string } }[]) => c.map((x) => x.person.accountId);

describe('suggestIssueCovers', () => {
  it('scores the assignee right before the owner +4 and dates it by the change that took the issue away', () => {
    const i = issue('A-1', { reporter: manu }, [], [history(lee, '2026-10-04T09:00:00.000Z', change('assignee', 'Priya Shah', 'Manu Parasuraman', 'u-priya'))]);
    const c = suggestIssueCovers(i, noDefault);
    expect(c).toEqual([{ person: { accountId: 'u-priya', displayName: 'Priya Shah' }, score: 4, reasons: ['Was assignee until Oct 4'] }]);
  });

  it('uses the last handover date when someone was assignee more than once', () => {
    const i = issue(
      'A-1',
      { reporter: manu },
      [],
      [
        history(lee, '2026-10-04T09:00:00.000Z', change('assignee', 'Priya Shah', 'Arjun Mehta', 'u-priya')),
        history(lee, '2026-11-09T09:00:00.000Z', change('assignee', 'Priya Shah', 'Manu Parasuraman', 'u-priya')),
      ],
    );
    const c = suggestIssueCovers(i, noDefault);
    expect(c[0].score).toBe(4);
    expect(c[0].reasons).toEqual(['Was assignee until Nov 9']);
  });

  it('gives comment authors +2 per comment with a cap of +6', () => {
    const one = comment(arjun, '2026-12-01T09:00:00.000Z', 'a');
    const many = [1, 2, 3, 4].map((d) => comment(priya, `2026-12-0${d}T10:00:00.000Z`, 'b'));
    const c = suggestIssueCovers(issue('A-1', { reporter: manu }, [one, ...many]), noDefault);
    expect(c.find((x) => x.person.accountId === 'u-arjun')).toMatchObject({ score: 2, reasons: ['Commented once'] });
    expect(c.find((x) => x.person.accountId === 'u-priya')).toMatchObject({ score: 6, reasons: ['Commented 4 times'] });
  });

  it('adds +1 for the reporter and +2 for the default cover, and adds them up for one person', () => {
    const c = suggestIssueCovers(issue('A-1', { reporter: lee }), ctx);
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ score: 3, reasons: ['Reported it', 'Your default cover'] });
    expect(c[0].person.accountId).toBe('u-lee');
  });

  it('gives the default cover a bonus even when they have nothing to do with the issue', () => {
    const c = suggestIssueCovers(issue('A-1', { reporter: manu }), ctx);
    expect(c).toEqual([{ person: person(lee), score: 2, reasons: ['Your default cover'] }]);
  });

  it('excludes the owner everywhere: as commenter, previous assignee, reporter and default cover', () => {
    const i = issue(
      'A-1',
      { reporter: manu },
      [comment(manu, '2026-12-01T09:00:00.000Z', 'mine')],
      [history(lee, '2026-10-04T09:00:00.000Z', change('assignee', 'Manu Parasuraman', 'Priya Shah', 'u-manu'))],
    );
    expect(suggestIssueCovers(i, { ...ctx, defaultCover: person(manu) })).toEqual([]);
  });

  it('excludes app and bot accounts, customers and inactive users', () => {
    const customer = { accountId: 'u-cust', displayName: 'Cora Customer', accountType: 'customer', active: true };
    const i = issue(
      'A-1',
      { reporter: manu },
      [
        comment(bot, '2026-12-01T09:00:00.000Z', 'Deploy finished'),
        comment(sam, '2026-12-02T09:00:00.000Z', 'I can help'),
        comment(customer, '2026-12-03T09:00:00.000Z', 'Thanks'),
        comment(arjun, '2026-12-04T09:00:00.000Z', 'Looking'),
      ],
    );
    expect(ids(suggestIssueCovers(i, noDefault))).toEqual(['u-arjun']);
  });

  it('excludes a previous assignee who the issue data shows is inactive', () => {
    const i = issue(
      'A-1',
      { reporter: manu },
      [comment(sam, '2026-12-02T09:00:00.000Z', 'I did start this')],
      [history(lee, '2026-10-04T09:00:00.000Z', change('assignee', 'Sam Old', 'Manu Parasuraman', 'u-sam'))],
    );
    expect(suggestIssueCovers(i, noDefault)).toEqual([]);
  });

  it('ranks by score and keeps the top 3', () => {
    const i = issue(
      'A-1',
      { reporter: lee },
      [
        comment(arjun, '2026-12-01T09:00:00.000Z', 'a'),
        comment(arjun, '2026-12-02T09:00:00.000Z', 'b'),
        comment(priya, '2026-12-03T09:00:00.000Z', 'c'),
        comment({ accountId: 'u-kim', displayName: 'Kim Ito', accountType: 'atlassian', active: true }, '2026-12-04T09:00:00.000Z', 'd'),
      ],
      [history(lee, '2026-10-04T09:00:00.000Z', change('assignee', 'Dana Cole', 'Manu Parasuraman', 'u-dana'))],
    );
    const c = suggestIssueCovers(i, noDefault);
    // arjun 4 and dana 4 (previous assignee) tie: arjun is more recent; priya 2 and kim 2 tie: kim is more recent; lee 1 (reporter) is cut
    expect(ids(c)).toEqual(['u-arjun', 'u-dana', 'u-kim']);
  });

  it('returns nothing when no one qualifies and there is no default cover', () => {
    expect(suggestIssueCovers(issue('A-1', { reporter: manu }), noDefault)).toEqual([]);
  });
});

describe('suggestPageCovers', () => {
  const edits = [
    { person: person(lee), at: '2026-12-14T15:00:00.000Z' },
    { person: person(priya), at: '2026-12-09T11:00:00.000Z' },
    { person: person(manu), at: '2026-12-13T11:00:00.000Z' },
  ];

  it('suggests the last editors other than the owner, newest first, then the default cover', () => {
    const c = suggestPageCovers(page('1', { recentEditors: edits }), { ...ctx, defaultCover: person(arjun) });
    expect(ids(c)).toEqual(['u-lee', 'u-priya', 'u-arjun']);
    expect(c[0]).toMatchObject({ score: 3, reasons: ['Edited the page on Dec 14'] });
    expect(c[2]).toMatchObject({ score: 2, reasons: ['Your default cover'] });
  });

  it('adds the default cover bonus on top for an editor who is also the default cover', () => {
    const c = suggestPageCovers(page('1', { recentEditors: edits }), ctx);
    expect(c[0]).toMatchObject({ score: 5, reasons: ['Edited the page on Dec 14', 'Your default cover'] });
    expect(ids(c)).toEqual(['u-lee', 'u-priya']);
  });

  it('counts a person once when they appear as last editor and in recent editors', () => {
    const p = page('1', { lastEditedBy: person(priya), lastEditedAt: '2026-12-10T10:00:00.000Z', recentEditors: [{ person: person(priya), at: '2026-12-10T10:00:00.000Z' }] });
    expect(suggestPageCovers(p, noDefault)).toEqual([{ person: person(priya), score: 3, reasons: ['Edited the page on Dec 10'] }]);
  });

  it('returns only the default cover when only the owner edited, and nothing without one', () => {
    const p = page('1', { lastEditedBy: person(manu), lastEditedAt: '2026-12-10T10:00:00.000Z' });
    expect(ids(suggestPageCovers(p, ctx))).toEqual(['u-lee']);
    expect(suggestPageCovers(p, noDefault)).toEqual([]);
  });
});

describe('looksLikeBot', () => {
  it('flags seeded service accounts but not people', () => {
    for (const n of ['config-fy26-bot', 'provision-fy26-5-bot', 'OneAtlassian Bitbucket', 'OneAtlassian Bitbucket0', 'field-demo-bot', 'Automation for Jira', '']) expect(looksLikeBot(n)).toBe(true);
    for (const n of ['Ryan Lee', 'Alana Grant', 'Abbott Smith', 'Robot Jones']) expect(looksLikeBot(n)).toBe(false);
  });
});
