import { describe, expect, it } from 'vitest';
import { buildRecap, isPassEcho, mainCover, type RecapInput } from '../src/core/recap';
import type { LedgerEntry } from '../src/core/types';
import {
  SITE, approvals, arjun, comment, adf, issue, lee, manu, men, mentionedUnanswered, newlyAssigned, priya, sam,
  scenarioCurrent, scenarioHandover, scenarioLedger, txt,
} from './fixtures/recap/scenario';

const input = (o: Partial<RecapInput> = {}): RecapInput => ({
  handover: scenarioHandover(),
  ledger: scenarioLedger(),
  current: scenarioCurrent(),
  newlyAssigned: newlyAssigned(),
  mentionedUnanswered: mentionedUnanswered(),
  approvals: approvals(),
  today: '2027-01-04',
  now: '2027-01-04T08:00:00.000Z',
  siteUrl: SITE,
  ...o,
});

const empty = { ledger: [], current: [], newlyAssigned: [], mentionedUnanswered: [], approvals: [] };
const texts = (lines: { key?: string; text: string }[]) => lines.map((l) => `${l.key}: ${l.text}`);

describe('buildRecap on the full scenario', () => {
  const r = buildRecap(input());

  it('writes the headline', () => {
    expect(r.headline).toBe('While you were out (Dec 23 to Jan 4): 1 closed, 2 decisions, 1 came back to you, 4 waiting on you.');
    expect(r.period).toEqual({ start: '2026-12-23', end: '2027-01-04' });
    expect(r.generatedAt).toBe('2027-01-04T08:00:00.000Z');
    expect(r.owner).toEqual(manu);
  });

  it('lists what waits on the owner, questions first, then approvals, then new work', () => {
    expect(texts(r.waitingOnYou)).toEqual([
      'PAY-15: Lee asked you on Jan 2: "Can you confirm the new API limits before we tell partners?"',
      'OPS-3: Arjun asked you on Dec 31: "Are we OK to drop the old region in Q1?"',
      'PAY-7: Arjun is waiting for your approval since Dec 19.',
      'PAY-40: Sam assigned it to you on Jan 2.',
    ]);
    expect(r.waitingOnYou[0].itemId).toBe('issue:PAY-15');
    expect(r.waitingOnYou[1].url).toBe(`${SITE}/browse/OPS-3`);
    expect(r.waitingOnYou[2].itemId).toBe('approval:PAY-7:1');
    expect(r.waitingOnYou[3].itemId).toBeUndefined();
  });

  it('finds what came back, closed, was decided, moved on, and stayed quiet', () => {
    expect(texts(r.cameBack)).toEqual(['PAY-21: Lee assigned it back to you on Jan 3.']);
    expect(texts(r.closed)).toEqual(['PAY-12: Priya closed it on Dec 30.']);
    expect(texts(r.decided)).toEqual([
      'PAY-12: Priya wrote on Dec 29: "Agreed with him: we\'ll go with three retries and an idempotency key."',
      'PAY-27: Arjun wrote on Dec 28: "The SRE team signed off on a p95 target of 800 ms."',
    ]);
    expect(r.decided[0].quote).toBe("Agreed with him: we'll go with three retries and an idempotency key.");
    expect(r.decided[0].actor?.accountId).toBe('u-priya');
    expect(texts(r.stillWithCover)).toEqual([
      'PAY-27: Arjun commented on Dec 28.',
      'PAY-18: Lee reassigned it to Sam on Dec 29.',
    ]);
    expect(texts(r.quiet)).toEqual([
      'PAY-24: Nothing has happened since you handed it over on Dec 22; Priya still has it.',
      'PAY-30: Nothing has happened since you handed it over on Dec 22.',
    ]);
  });

  it('never includes excluded items, or one item in two main sections', () => {
    const main = [...r.waitingOnYou, ...r.cameBack, ...r.closed, ...r.stillWithCover, ...r.quiet].map((l) => l.key);
    expect(main).not.toContain('PAY-33');
    expect(new Set(main).size).toBe(main.length);
  });

  it('fills an actor name the ledger lacks from REST, and dedupes overlaps', () => {
    const current = scenarioCurrent().map((i) => (i.key === 'PAY-27' ? { ...i, fields: { ...i.fields, comment: { comments: [] } } } : i));
    const r2 = buildRecap(input({ current }));
    expect(texts(r2.stillWithCover)[0]).toBe('PAY-27: Arjun moved it to In Review on Dec 28.');
  });
});

describe('buildRecap edge cases', () => {
  it('says it was quiet when nothing happened', () => {
    const h = scenarioHandover();
    const current = h.items
      .filter((i) => i.kind === 'issue')
      .map((i) => issue(i.key!, i.title, { status: 'To Do', cat: 'new', assignee: i.mode === 'assign' ? i.cover : i.facts.assignee }));
    const r = buildRecap(input({ ...empty, current }));
    expect(r.headline).toBe('While you were out (Dec 23 to Jan 4): it was quiet.');
    expect(r.quiet.length).toBe(7);
  });

  it('ends the period today when back early, and at the end date when back late', () => {
    const early = buildRecap(input({ ...empty, today: '2026-12-30' }));
    expect(early.period.end).toBe('2026-12-30');
    expect(early.headline).toMatch(/^While you were out \(Dec 23 to Dec 30\)/);
    expect(buildRecap(input({ ...empty, today: '2027-01-09' })).period.end).toBe('2027-01-04');
  });

  it('uses today as the end for someone leaving (no end date)', () => {
    const h = { ...scenarioHandover(), reason: 'leaving' as const, end: undefined };
    expect(buildRecap(input({ handover: h, today: '2027-01-02' })).period.end).toBe('2027-01-02');
  });

  it('drops a question once the owner replied', () => {
    const answered = scenarioCurrent().map((i) =>
      i.key === 'PAY-15'
        ? { ...i, fields: { ...i.fields, comment: { comments: [...i.fields.comment!.comments, comment(manu, '2027-01-02T12:00:00.000Z', 'Yes, 500 per minute.')] } } }
        : i,
    );
    const r = buildRecap(input({ current: answered }));
    expect(r.waitingOnYou.map((l) => l.key)).not.toContain('PAY-15');
    expect(r.stillWithCover.find((l) => l.key === 'PAY-15')?.text).toBe('Manu commented on Jan 2, and Priya has it now.');
  });

  it('says "mentioned you" without a question, and notes when it came back too', () => {
    const current = scenarioCurrent().map((i) =>
      i.key === 'PAY-21'
        ? { ...i, fields: { ...i.fields, comment: { comments: [comment(lee, '2027-01-03T17:41:00.000Z', adf(men(manu), txt(' rules attached, over to you')))] } } }
        : i,
    );
    const r = buildRecap(input({ current }));
    expect(r.waitingOnYou.find((l) => l.key === 'PAY-21')?.text).toBe('Lee mentioned you on Jan 3: "Rules attached, over to you". It is assigned to you again.');
    expect(r.cameBack).toEqual([]);
    expect(r.headline).toContain('5 waiting on you');
    expect(r.headline).not.toContain('came back');
  });

  it('works from the ledger alone when REST has nothing', () => {
    const ledger: LedgerEntry[] = [
      { handoverId: 'h1', issueKey: 'PAY-21', type: 'assignee_changed', at: '2027-01-03T10:00:00.000Z', actor: lee, to: 'Manu Parasuraman', toId: 'u-manu' },
      { handoverId: 'h1', issueKey: 'PAY-12', type: 'resolved', at: '2026-12-30T11:00:00.000Z', actor: priya, to: 'Done' },
      { handoverId: 'h1', issueKey: 'PAY-18', type: 'commented', at: '2026-12-26T10:00:00.000Z', actor: sam, excerpt: 'We decided to drop the PDF export.', mentionsOwner: false },
      { handoverId: 'other', issueKey: 'PAY-24', type: 'commented', at: '2026-12-26T10:00:00.000Z', actor: sam, excerpt: 'Not ours' },
    ];
    const r = buildRecap(input({ ...empty, ledger }));
    expect(texts(r.cameBack)).toEqual(['PAY-21: Lee assigned it back to you on Jan 3.']);
    expect(texts(r.closed)).toEqual(['PAY-12: Priya closed it on Dec 30.']);
    expect(r.decided[0].quote).toBe('We decided to drop the PDF export.');
    expect(r.stillWithCover.map((l) => l.text)).toEqual(['Sam commented on Dec 26, and Priya has it now.']);
    expect(r.quiet.map((l) => l.key)).toContain('PAY-24');
    expect(r.headline).toBe('While you were out (Dec 23 to Jan 4): 1 closed, 1 decision, 1 came back to you.');
  });

  it('a reopened item is not closed', () => {
    const ledger: LedgerEntry[] = [
      { handoverId: 'h1', issueKey: 'PAY-24', type: 'resolved', at: '2026-12-26T10:00:00.000Z', actor: priya },
      { handoverId: 'h1', issueKey: 'PAY-24', type: 'reopened', at: '2026-12-27T10:00:00.000Z', actor: lee },
    ];
    const r = buildRecap(input({ ...empty, ledger }));
    expect(r.closed).toEqual([]);
    expect(r.stillWithCover.find((l) => l.key === 'PAY-24')?.text).toBe('Lee reopened it on Dec 27, and Priya has it now.');
  });

  it('says nothing needs you when things only moved along', () => {
    const ledger: LedgerEntry[] = [{ handoverId: 'h1', issueKey: 'PAY-24', type: 'status_changed', at: '2026-12-26T10:00:00.000Z', actor: priya, to: 'In Progress' }];
    const r = buildRecap(input({ ...empty, ledger }));
    expect(r.headline).toBe('While you were out (Dec 23 to Jan 4): nothing needs you, and 1 thing moved along.');
    expect(r.stillWithCover[0].text).toBe('Priya moved it to In Progress on Dec 26.');
  });

  it('skips newly assigned or mentioned issues that are done, handed over, old or answered', () => {
    const r = buildRecap(
      input({
        newlyAssigned: [issue('PAY-41', 'Done one', { cat: 'done', assignee: manu }), issue('PAY-21', 'Dup', { assignee: manu })],
        mentionedUnanswered: [
          issue('OPS-4', 'Answered', { comments: [comment(arjun, '2026-12-31T10:00:00.000Z', adf(men(manu), txt(' ok?'))), comment(manu, '2027-01-01T10:00:00.000Z', 'Yes.')] }),
          issue('OPS-5', 'Old', { comments: [comment(arjun, '2026-12-01T10:00:00.000Z', adf(men(manu), txt(' ok?')))] }),
        ],
        approvals: [],
      }),
    );
    expect(r.waitingOnYou.map((l) => l.key)).toEqual(['PAY-15']);
  });

  it('newly assigned without changelog falls back to plain words', () => {
    const r = buildRecap(input({ newlyAssigned: [issue('PAY-42', 'New', { assignee: manu, created: '2026-12-28T10:00:00.000Z' })], mentionedUnanswered: [], approvals: [] }));
    expect(r.waitingOnYou.find((l) => l.key === 'PAY-42')?.text).toBe('It was assigned to you on Dec 28.');
  });

  it('a done item with no ledger entry still counts as closed', () => {
    const current = [issue('PAY-24', 'Clean up stale feature flags', { cat: 'done', status: 'Done', assignee: priya, resolutiondate: '2026-12-31T09:00:00.000Z' })];
    const r = buildRecap(input({ ...empty, current }));
    expect(texts(r.closed)).toEqual(['PAY-24: It was closed on Dec 31.']);
  });
});

describe('mainCover (Recap.cover)', () => {
  it('names the person covering most items', () => {
    const h = scenarioHandover();
    const r = buildRecap(input({ handover: h }));
    expect(r.cover).toBeDefined();
    expect(mainCover(h)?.accountId).toBe(r.cover?.accountId);
  });
  it('falls back to the default cover when no item has a cover', () => {
    const h = scenarioHandover();
    const bare = { ...h, items: h.items.map(({ cover: _c, ...rest }) => rest) };
    expect(mainCover(bare)?.accountId).toBe(h.defaultCover?.accountId);
  });
});

describe('pass echo and early return', () => {
  const h = () => scenarioHandover();
  it('drops the owner\'s pass (assignment to the cover, handover comment) but keeps other owner changes', () => {
    const hh = h();
    const passed = Date.parse(hh.passedAt!);
    const at = new Date(passed + 30_000).toISOString();
    const item = hh.items.find((i) => i.cover)!;
    const base = { handoverId: hh.id, issueKey: item.key!, at, actor: hh.owner };
    expect(isPassEcho({ ...base, type: 'assignee_changed', toId: item.cover!.accountId, to: item.cover!.displayName }, hh, passed)).toBe(true);
    expect(isPassEcho({ ...base, type: 'commented', excerpt: 'Handed over by Baton. Manu is away.' }, hh, passed)).toBe(true);
    expect(isPassEcho({ ...base, type: 'assignee_changed', toId: hh.owner.accountId }, hh, passed)).toBe(false);
    expect(isPassEcho({ ...base, type: 'resolved', to: 'Done' }, hh, passed)).toBe(false);
    expect(isPassEcho({ ...base, actor: item.cover, type: 'assignee_changed', toId: item.cover!.accountId }, hh, passed)).toBe(false);
  });
  it('a return before the leave starts runs the period from the pass day, never backwards', () => {
    const hh = { ...h(), start: '2026-12-23', passedAt: '2026-12-15T09:00:00.000Z' };
    const r = buildRecap(input({ handover: hh, today: '2026-12-15', now: '2026-12-15T10:00:00.000Z' }));
    expect(r.period).toEqual({ start: '2026-12-15', end: '2026-12-15' });
  });
});
