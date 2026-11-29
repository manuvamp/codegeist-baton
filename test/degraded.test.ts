// The degraded paths: no Confluence, no cover, nobody else on the site. They must read as intentional.
import { describe, expect, it } from 'vitest';
import { adfToText } from '../src/core/adf';
import { modeForCover } from '../src/core/cover';
import { demoActor } from '../src/core/ledger';
import { pickDefaultProject } from '../src/core/projects';
import { buildRecap } from '../src/core/recap';
import { briefingLine, firstName, issueHandoverComment, renderHandoverPage, returnedStatusHtml } from '../src/core/render';
import { failedSteps, isFailed, isSkipped, skippedSummary } from '../src/core/results';
import { planTakeBack } from '../src/core/takeback';
import type { Handover, PassResult, WorkItem } from '../src/core/types';
import { applyPatches } from '../src/forge/service';
import { SITE, item, manu, priya, scenarioHandover } from './fixtures/recap/scenario';

const TODAY = '2026-12-20';
const noCover = (h: Handover): Handover => ({
  ...h,
  defaultCover: undefined,
  items: h.items.map((i): WorkItem => {
    const { cover: _cover, ...rest } = i;
    return { ...rest, candidates: [], mode: 'none' };
  }),
});

describe('skipped steps are not failures', () => {
  const page: PassResult = { itemId: 'page', action: 'page', ok: false, skipped: true, error: 'Skipped: Confluence is not available, so Baton did not create the handover page.' };
  const real: PassResult = { itemId: 'issue:A-1', action: 'assign', ok: false, error: 'Nope' };
  const fine: PassResult = { itemId: 'issue:A-1', action: 'comment', ok: true };

  it('tells a skipped step from a failed one', () => {
    expect(isSkipped(page)).toBe(true);
    expect(isFailed(page)).toBe(false);
    expect(isFailed(real)).toBe(true);
    expect(isSkipped(fine)).toBe(false);
    expect(isFailed(fine)).toBe(false);
    expect(failedSteps([page, real, fine])).toEqual([real]);
  });

  it('reads a result stored before the flag existed (error starts with "Skipped:")', () => {
    const legacy: PassResult = { itemId: 'page', action: 'page', ok: false, error: 'Skipped: Confluence is not available, so Baton did not create the handover page.' };
    expect(isSkipped(legacy)).toBe(true);
    expect(failedSteps([legacy])).toEqual([]);
  });

  it('says what was skipped and why', () => {
    expect(skippedSummary([fine])).toBeUndefined();
    expect(skippedSummary([page, fine])).toBe('The handover page was skipped because this site has no Confluence; everything else is done.');
    const noCoverStep: PassResult = { itemId: 'issue:A-1', action: 'assign', ok: false, skipped: true, error: 'Skipped: no cover was chosen for this item, so Baton only recorded it.' };
    expect(skippedSummary([noCoverStep])).toBe('1 step was skipped because no cover was chosen for it; everything else is done.');
    expect(skippedSummary([page, noCoverStep, { ...noCoverStep, itemId: 'issue:A-2' }])).toBe(
      'The handover page was skipped because this site has no Confluence, and 2 steps were skipped because no cover was chosen for them; everything else is done.',
    );
  });
});

describe('a handover with no cover', () => {
  const h = noCover(scenarioHandover());

  it('never prints a placeholder name: the page, the briefing and the issue comment say it plainly', () => {
    const html = renderHandoverPage(h, { today: TODAY, siteUrl: SITE }).storageHtml;
    expect(html).toContain('Manu is handing over 8 things. No cover was chosen: everything stays with Manu, and Baton only records it.');
    expect(html).toContain('No cover chosen');
    expect(html).not.toMatch(/someone|Someone/);
    expect(briefingLine(h, TODAY)).toBe('Manu is handing over 8 things. No cover was chosen: everything stays with Manu, and Baton only records it.');
    const first = adfToText(issueHandoverComment(h.items[0]!, h)).split('\n')[0]!;
    expect(first).toMatch(/No cover was chosen: it stays with Manu, and Baton only records it\.$/);
    expect(first).not.toMatch(/someone/i);
  });

  it('the take-back plan keeps everything with the owner and says why', () => {
    const plan = planTakeBack(h, []);
    expect(plan.steps.length).toBeGreaterThan(0);
    expect(plan.steps.every((s) => s.action === 'leave_alone')).toBe(true);
    expect(plan.steps.filter((s) => s.why === 'Stays with you: no cover was chosen').length).toBeGreaterThan(0);
    expect(plan.steps.some((s) => /someone/i.test(s.why))).toBe(false);
  });

  it('the Returned line works without a cover', () => {
    expect(returnedStatusHtml(h, TODAY)).toContain('Manu has taken the work back.');
  });

  it('the recap has no cover and no "someone"', () => {
    const r = buildRecap({ handover: { ...h, status: 'active', passedAt: '2026-12-23T08:00:00.000Z' }, ledger: [], current: [], newlyAssigned: [], mentionedUnanswered: [], approvals: [], today: '2027-01-04', now: '2027-01-04T08:00:00.000Z', siteUrl: SITE });
    expect(r.cover).toBeUndefined();
    expect(JSON.stringify(r)).not.toMatch(/someone/i);
  });
});

describe('demo colleague names', () => {
  it('a generic demo colleague keeps its whole name instead of shrinking to "a"', () => {
    const named = demoActor({ accountId: 'app', displayName: 'Baton' }, 'Demo: (on behalf of a colleague) Agreed.');
    expect(named?.displayName).toBe('A colleague (demo)');
    expect(firstName(named)).toBe('A colleague (demo)');
    expect(firstName({ accountId: 'x', displayName: 'Ryan Lee (demo)' })).toBe('Ryan');
    expect(firstName({ accountId: 'x', displayName: 'a colleague (demo)' })).toBe('A colleague (demo)');
  });
});

describe('the first cover on an item that had none', () => {
  const base = scenarioHandover();
  const bare = noCover(base);
  const own = bare.items.find((i) => i.kind === 'issue' && i.facts.assignee?.accountId === manu.accountId)!;

  it('turns "only record it" into the usual action, and removing the cover goes back to none', () => {
    expect(modeForCover(own, priya, manu.accountId)).toBe('assign');
    expect(modeForCover(own, undefined, manu.accountId)).toBe('none');
    const withCover = applyPatches(bare, [{ id: own.id, cover: priya }], '2026-12-20T00:00:00.000Z');
    expect(withCover.items.find((i) => i.id === own.id)).toMatchObject({ cover: priya, mode: 'assign' });
    const without = applyPatches(withCover, [{ id: own.id, cover: null }], '2026-12-20T00:00:00.000Z');
    const back = without.items.find((i) => i.id === own.id)!;
    expect(back.cover).toBeUndefined();
    expect(back.mode).toBe('none');
  });

  it('keeps a mode the owner chose on purpose', () => {
    const x = applyPatches(bare, [{ id: own.id, cover: priya, mode: 'watch' }], '2026-12-20T00:00:00.000Z');
    expect(x.items.find((i) => i.id === own.id)?.mode).toBe('watch');
  });
});

describe('demo project default', () => {
  const sample = { key: 'SAM1', name: '(Example) Billing System Dev', projectTypeKey: 'software' };
  const mine = { key: 'KAN', name: 'Judge Test', projectTypeKey: 'software' };
  const biz = { key: 'BIZ', name: 'Ops tasks', projectTypeKey: 'business' };

  it('prefers a real software project over a sample, then any real project, then the first', () => {
    expect(pickDefaultProject([sample, mine])?.key).toBe('KAN');
    expect(pickDefaultProject([sample, biz, mine])?.key).toBe('KAN');
    expect(pickDefaultProject([sample, biz])?.key).toBe('BIZ');
    expect(pickDefaultProject([sample])?.key).toBe('SAM1');
    expect(pickDefaultProject([])).toBeUndefined();
    expect(pickDefaultProject([{ key: 'T1', name: 'Marketing template' }, { key: 'M1', name: 'Marketing' }])?.key).toBe('M1');
  });
});

// keep the unused import honest: item() builds fixtures other tests share
void item;
