// Fixes from the live regression 2026-11-29 (docs/live-test-2.md).
import { describe, expect, it } from 'vitest';
import { issueFacts } from '../src/core/build';
import { suggestIssueCovers } from '../src/core/cover';
import { coversInOrder } from '../src/core/covers';
import { demoPerson, parseDemoComment, viewComment } from '../src/core/demo';
import { findItemById } from '../src/core/ids';
import { eventToEntries, preferDemoActors, tidyEntries } from '../src/core/ledger';
import { spaceLabel } from '../src/core/projects';
import { buildRecap } from '../src/core/recap';
import { coverStateOfPlay } from '../src/core/render';
import type { JiraIssue } from '../src/core/raw';
import type { LedgerEntry, Person, WorkItem } from '../src/core/types';
import { adf, change, comment, ctx, history, issue, manu, noDefault, person } from './fixtures/gather/factory';
import { SITE, history as rHistory, manu as rManu, priya as rPriya, scenarioCurrent, scenarioHandover, ju } from './fixtures/recap/scenario';

const app = { accountId: 'app-1', displayName: 'Baton', accountType: 'app' } as const;
const user = (id: string, name: string) => ({ accountId: id, displayName: name, accountType: 'atlassian', active: true });
const alana = user('u-alana', 'Alana Grant');
const ryan = user('u-ryan', 'Ryan Lee');
const kevin = user('u-kevin', 'Kevin Campbell');
const ids = (c: { person: { accountId: string } }[]) => c.map((x) => x.person.accountId);
const demoComment = (who: string, at: string, text: string) => comment(app as any, at, adf(`Demo: (on behalf of ${who}) `, manu, ' ' + text));

describe('1. findItemById', () => {
  const items = [
    { id: 'issue:MSD-22', kind: 'issue', key: 'MSD-22' },
    { id: 'page:4063234', kind: 'page', pageId: '4063234' },
    { id: 'approval:MSD-9', kind: 'approval', key: 'MSD-9' },
    { id: 'issue:MSD-9', kind: 'issue', key: 'MSD-9' },
  ] as WorkItem[];
  const f = (x: unknown) => findItemById(items, x)?.id;

  it('accepts the exact id, a duplicated kind prefix, a bare key, a bare page id, page:<id> and approval:<KEY>', () => {
    expect(f('issue:MSD-22')).toBe('issue:MSD-22');
    expect(f('issue:page:4063234')).toBe('page:4063234');
    expect(f('page:page:4063234')).toBe('page:4063234');
    expect(f('MSD-22')).toBe('issue:MSD-22');
    expect(f('msd-22')).toBe('issue:MSD-22');
    expect(f('issue:issue:MSD-22')).toBe('issue:MSD-22');
    expect(f('4063234')).toBe('page:4063234');
    expect(f('page:4063234')).toBe('page:4063234');
    expect(f('approval:MSD-9')).toBe('approval:MSD-9');
    expect(f('approval:MSD-9:3')).toBe('approval:MSD-9'); // an older id with the step number
    expect(f(' `issue:MSD-22` ')).toBe('issue:MSD-22');
  });

  it('keeps an approval and an issue with the same key apart, and finds nothing for an unknown id', () => {
    expect(f('MSD-9')).toBe('issue:MSD-9');
    expect(f('approval:MSD-9')).toBe('approval:MSD-9');
    expect(f('MSD-99')).toBeUndefined();
    expect(f('9999')).toBeUndefined();
    expect(f('')).toBeUndefined();
    expect(f(undefined)).toBeUndefined();
  });
});

describe('2. cover suggestion weighs previous assignees by recency', () => {
  const colleagues: Person[] = [person(kevin as any), person(ryan as any)];
  const defaultThenColleague = [
    history(manu, '2026-11-29T05:00:00.000Z', change('assignee', 'Alana Grant', 'Ryan Lee', 'u-alana')),
    history(manu, '2026-11-29T05:00:05.000Z', change('assignee', 'Ryan Lee', 'Manu Parasuraman', 'u-ryan')),
  ];

  it('gives the assignee right before the owner +4 and the project default +1', () => {
    const c = suggestIssueCovers(issue('MSD-22', { reporter: manu }, [], defaultThenColleague), noDefault);
    expect(c.map((x) => [x.person.displayName, x.score])).toEqual([['Ryan Lee', 4], ['Alana Grant', 1]]);
    expect(c[0].reasons).toEqual(['Was assignee until Nov 29']);
  });

  it('still prefers the colleague when the default cover is Alana (+2 for her makes 3, Ryan keeps 4)', () => {
    const c = suggestIssueCovers(issue('MSD-22', { reporter: manu }, [], defaultThenColleague), { ...ctx, defaultCover: person(alana as any) });
    expect(c[0].person.accountId).toBe('u-ryan');
  });

  it('counts each earlier assignee +1 and breaks ties by recency', () => {
    const hs = [
      history(manu, '2026-11-01T09:00:00.000Z', change('assignee', 'Alana Grant', 'Max Taylor', 'u-alana')),
      history(manu, '2026-11-10T09:00:00.000Z', change('assignee', 'Max Taylor', 'Ryan Lee', 'u-max')),
      history(manu, '2026-11-20T09:00:00.000Z', change('assignee', 'Ryan Lee', 'Manu Parasuraman', 'u-ryan')),
    ];
    const c = suggestIssueCovers(issue('A-1', { reporter: manu }, [], hs), noDefault);
    expect(c.map((x) => [x.person.displayName, x.score])).toEqual([['Ryan Lee', 4], ['Max Taylor', 1], ['Alana Grant', 1]]); // Max lost it later than Alana
  });

  it('credits the colleague a demo comment speaks for when they are on the issue or among the demo colleagues', () => {
    const i = issue('MSD-21', { reporter: manu }, [demoComment('Kevin Campbell', '2026-11-29T05:01:00.000Z', 'can you share the draft?')], defaultThenColleague);
    // Kevin is not on the issue: skipped without the demo colleagues, credited with them.
    expect(ids(suggestIssueCovers(i, noDefault))).toEqual(['u-ryan', 'u-alana']);
    const c = suggestIssueCovers(i, { ...noDefault, demoColleagues: colleagues });
    expect(c.find((x) => x.person.accountId === 'u-kevin')).toMatchObject({ score: 2, reasons: ['Commented once'] });
    // The app account itself is never a candidate.
    expect(ids(c)).not.toContain('app-1');
  });

  it('resolves the colleague from a user already on the issue', () => {
    const hs = [history(kevin as any, '2026-11-29T05:00:00.000Z', change('assignee', 'Alana Grant', 'Manu Parasuraman', 'u-alana'))];
    const i = issue('MSD-21', { reporter: manu }, [demoComment('Kevin Campbell', '2026-11-29T05:01:00.000Z', 'can you share the draft?')], hs);
    expect(ids(suggestIssueCovers(i, noDefault))).toEqual(['u-alana', 'u-kevin']); // Alana +4 (right before the owner); Kevin +2 as the commenter the demo comment speaks for
  });
});

describe('7. demo comments read as "Name (demo): text"', () => {
  it('strips the prefix and the leading self-mention', () => {
    expect(parseDemoComment('Demo: (on behalf of Ryan Lee) @Manu Vamp Can you confirm the date?', ['Manu Vamp'])).toEqual({ who: 'Ryan Lee', body: 'Can you confirm the date?' });
    expect(parseDemoComment('Demo: (on behalf of Ryan Lee) @Manu can you confirm?', ['Manu Vamp', 'Manu'])).toEqual({ who: 'Ryan Lee', body: 'Can you confirm?' });
    expect(parseDemoComment('Demo: (on behalf of a colleague) Agreed: we\'ll go with it.', [])).toEqual({ who: 'a colleague', body: "Agreed: we'll go with it." });
    expect(parseDemoComment('A normal comment', [])).toBeUndefined();
    expect(viewComment({ displayName: 'Baton', accountType: 'app' }, 'Demo: (on behalf of Ryan Lee) Hi', [])).toEqual({ name: 'Ryan Lee (demo)', text: 'Hi', demo: true });
    expect(viewComment({ displayName: 'Sam', accountType: 'atlassian' }, 'Demo: (on behalf of Ryan Lee) Hi', [])).toMatchObject({ name: 'Sam', demo: false });
  });

  it('shows demo comments in the facts: recentComments, lastQuestion and lastActivity', () => {
    const i = issue('MSD-22', {}, [demoComment('Ryan Lee', '2026-11-29T05:01:00.000Z', 'can you confirm the retry limit before Friday?')]);
    const f = issueFacts(i, manu.accountId, '2026-11-29');
    expect(f.lastQuestion).toMatchObject({ by: { displayName: 'Ryan Lee (demo)' }, excerpt: 'Can you confirm the retry limit before Friday?' });
    expect(f.lastActivity).toMatchObject({ by: { displayName: 'Ryan Lee (demo)' }, what: 'commented' });
    expect(f.recentComments?.[0]).toMatchObject({ by: { displayName: 'Ryan Lee (demo)' }, excerpt: 'Can you confirm the retry limit before Friday?' });
  });

  it('shows demo comments in ledger entries, from events and from stored entries', () => {
    const h = scenarioHandover();
    const ev = eventToEntries(
      {
        eventType: 'avi:jira:commented:issue',
        issue: { id: '1', key: 'PAY-24' },
        comment: { id: 'c', author: ju({ accountId: 'app-1', displayName: 'Baton' }), created: '2027-01-01T10:00:00.000Z', body: adf('Demo: (on behalf of Priya Sharma) ', manu, ' Agreed: three retries.') as any },
      },
      h,
    );
    expect(ev[0]).toMatchObject({ actor: { displayName: 'Priya Sharma (demo)' }, excerpt: 'Agreed: three retries.' });
    const old: LedgerEntry = { handoverId: 'h1', issueKey: 'PAY-24', type: 'commented', at: '2027-01-01T10:00:00.000Z', actor: { accountId: 'app-1', displayName: 'Baton' }, excerpt: 'Demo: (on behalf of Priya Sharma) @Manu Parasuraman Agreed: three retries.' };
    expect(tidyEntries([old], h.owner)[0]).toMatchObject({ actor: { displayName: 'Priya Sharma (demo)' }, excerpt: 'Agreed: three retries.' });
  });
});

describe('8. the simulation credits the demo cover, not the owner', () => {
  const closeAt = '2027-01-02T10:00:00.000Z';
  const owned = (key: string) => ({
    resolved: rHistory(rManu as any, closeAt, [{ field: 'status', fromString: 'In Progress', toString: 'Done' }, { field: 'resolution', to: '10000', toString: 'Done' }]),
    key,
  });
  const current = (): JiraIssue[] =>
    scenarioCurrent().map((i) =>
      i.key === 'PAY-12' ? { ...i, fields: { ...i.fields, comment: { comments: [] } }, changelog: { histories: [owned('PAY-12').resolved] } } : i,
    );
  const ledger: LedgerEntry[] = [{ handoverId: 'h1', issueKey: 'PAY-12', type: 'resolved', at: '2027-01-02T10:00:05.000Z', actor: demoPerson(rPriya), from: 'In Progress', to: 'Done' }];
  const input = (l: LedgerEntry[]) => ({ handover: scenarioHandover(), ledger: l, current: current(), newlyAssigned: [], mentionedUnanswered: [], approvals: [], today: '2027-01-04', now: '2027-01-04T08:00:00.000Z', siteUrl: SITE });

  it('names the demo cover when REST history shows the owner for the same change', () => {
    const r = buildRecap(input(ledger));
    expect(r.closed.map((l) => l.text)).toEqual(['Priya Sharma (demo) closed it on Jan 2.']);
    expect(r.closed[0].actor?.displayName).toBe('Priya Sharma (demo)');
  });

  it('without a demo ledger entry the owner stays the actor (real changes are never rewritten)', () => {
    const r = buildRecap(input([]));
    expect(r.closed[0].text).toBe('Manu closed it on Jan 2.');
  });

  it('preferDemoActors only touches owner entries that match a demo entry (same issue and type, within 2 minutes)', () => {
    const e = (over: Partial<LedgerEntry>): LedgerEntry => ({ handoverId: 'h1', issueKey: 'PAY-12', type: 'resolved', at: closeAt, actor: rManu, ...over });
    const out = preferDemoActors([e({}), e({ issueKey: 'PAY-15' }), e({ type: 'assignee_changed' }), e({ at: '2027-01-02T10:05:00.000Z' }), e({ actor: rPriya })], ledger, rManu.accountId);
    expect(out.map((x) => x.actor?.displayName)).toEqual(['Priya Sharma (demo)', 'Manu Parasuraman', 'Manu Parasuraman', 'Manu Parasuraman', 'Priya Sharma']);
  });

  it('a simulated hand-back reads "<cover> (demo) assigned it back to you"', () => {
    const h = scenarioHandover();
    const hist = rHistory(rManu as any, '2027-01-02T11:00:00.000Z', [{ field: 'assignee', from: 'u-priya', fromString: 'Priya Sharma', to: 'u-manu', toString: 'Manu Parasuraman' }]);
    const cur = scenarioCurrent().map((i) => (i.key === 'PAY-24' ? { ...i, fields: { ...i.fields, assignee: ju(rManu) }, changelog: { histories: [hist] } } : i));
    const l: LedgerEntry[] = [{ handoverId: 'h1', issueKey: 'PAY-24', type: 'assignee_changed', at: '2027-01-02T11:00:03.000Z', actor: demoPerson(rPriya), from: 'Priya Sharma', to: 'Manu Parasuraman', toId: 'u-manu' }];
    const r = buildRecap({ ...input(l), handover: h, current: cur });
    expect(r.cameBack.find((x) => x.key === 'PAY-24')?.text).toBe('Priya Sharma (demo) assigned it back to you on Jan 2.');
  });
});

describe('4. covers are named default cover first, then by item count', () => {
  const ryan2: Person = { accountId: 'r', displayName: 'Ryan Lee' };
  const alana2: Person = { accountId: 'a', displayName: 'Alana Grant' };
  const c = (p?: Person) => ({ cover: p });
  it('names the default cover first even when another cover has more items', () => {
    expect(coversInOrder([c(alana2), c(alana2), c(alana2), c(ryan2), c(ryan2)], ryan2).map((p) => p.displayName)).toEqual(['Ryan Lee', 'Alana Grant']);
  });
  it('without a default cover among them, the cover with the most items first', () => {
    expect(coversInOrder([c(alana2), c(ryan2), c(ryan2), c()], undefined).map((p) => p.displayName)).toEqual(['Ryan Lee', 'Alana Grant']);
    expect(coversInOrder([c(alana2), c(ryan2)], manu as any).map((p) => p.displayName)).toEqual(['Alana Grant', 'Ryan Lee']);
  });
});

describe('5. space labels', () => {
  it('never shows a raw key; a personal space reads "<Name> (personal space)"', () => {
    expect(spaceLabel({ key: '~61a5022af241500072f7d67c', name: 'Manu Vamp' })).toBe('Manu Vamp (personal space)');
    expect(spaceLabel({ key: 'MD', name: 'Mobile Development' })).toBe('Mobile Development');
    expect(spaceLabel({ key: 'X1', name: 'Mine', type: 'personal' })).toBe('Mine (personal space)');
    expect(spaceLabel({ key: '~61a5', name: '' })).toBe('Personal space');
  });
});

describe('6. the cover reads the state of play about the owner', () => {
  it('rewords "while you are away" for the cover and leaves the owner view alone', () => {
    const h = scenarioHandover();
    const item = h.items.find((i) => i.key === 'PAY-12')!;
    const ownerText = { ...item, stateOfPlay: { ...item.stateOfPlay, stands: 'Backlog. Ryan asked for confirmation on Nov 29. Due Dec 8, while you are away.' } };
    const s = coverStateOfPlay(ownerText, h, '2026-12-22');
    expect(s.stands).toBe('Backlog. Ryan asked for confirmation on Nov 29. Due Dec 8, during the handover.');
    expect(ownerText.stateOfPlay.stands).toContain('while you are away'); // the owner's copy is untouched
  });
});
