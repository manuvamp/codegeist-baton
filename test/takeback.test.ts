import { describe, expect, it } from 'vitest';
import { planTakeBack } from '../src/core/takeback';
import { history, issue, lee, manu, priya, sam, scenarioCurrent, scenarioHandover } from './fixtures/recap/scenario';

const assignItem = (from: { accountId: string; displayName: string } | null, to: { accountId: string; displayName: string } | null) => ({
  field: 'assignee',
  from: from?.accountId ?? null,
  fromString: from?.displayName ?? null,
  to: to?.accountId ?? null,
  toString: to?.displayName ?? null,
});

describe('planTakeBack', () => {
  it('plans the scenario: reassign what is still with the cover, leave the rest with a reason', () => {
    const plan = planTakeBack(scenarioHandover(), scenarioCurrent());
    expect(plan.steps.map((s) => [s.key, s.action, s.why])).toEqual([
      ['PAY-12', 'leave_alone', 'Closed'],
      ['PAY-15', 'reassign_to_owner', 'Still with Priya, assigned by Baton'],
      ['PAY-18', 'leave_alone', 'Lee reassigned it to Sam on Dec 29'],
      ['PAY-21', 'leave_alone', 'Already back with you'],
      ['PAY-24', 'reassign_to_owner', 'Still with Priya, assigned by Baton'],
      ['PAY-27', 'leave_alone', 'Watch only'],
      ['PAY-30', 'leave_alone', 'Left with you (set to Leave)'],
    ]);
    expect(plan.steps[1]).toEqual({ itemId: 'issue:PAY-15', key: 'PAY-15', title: 'Update API rate limits for partners', action: 'reassign_to_owner', why: 'Still with Priya, assigned by Baton' });
  });

  it('skips excluded items, pages and approvals', () => {
    const keys = planTakeBack(scenarioHandover(), scenarioCurrent()).steps.map((s) => s.itemId);
    expect(keys).not.toContain('issue:PAY-33');
    expect(keys.some((k) => k.startsWith('page:') || k.startsWith('approval:'))).toBe(false);
  });

  it('never reassigns an item whose assign failed or was never recorded', () => {
    const h = scenarioHandover();
    h.results = h.results!.map((r) => (r.itemId === 'issue:PAY-15' ? { ...r, ok: false, error: 'No permission' } : r));
    expect(planTakeBack(h, scenarioCurrent()).steps.find((s) => s.key === 'PAY-15')).toMatchObject({ action: 'leave_alone', why: 'Baton did not reassign it, so it stayed with you' });
    expect(planTakeBack({ ...h, results: undefined }, scenarioCurrent()).steps.every((s) => s.action === 'leave_alone')).toBe(true);
  });

  it('leaves an item alone when its current state is unknown', () => {
    const current = scenarioCurrent().filter((i) => i.key !== 'PAY-15');
    expect(planTakeBack(scenarioHandover(), current).steps.find((s) => s.key === 'PAY-15')?.why).toBe('Could not read it now, so Baton will not touch it');
  });

  it('explains moves by whoever made them', () => {
    const h = scenarioHandover();
    const took = [issue('PAY-15', 'x', { assignee: sam, histories: [history(sam, '2026-12-30T10:00:00.000Z', [assignItem(priya, sam)])] })];
    expect(planTakeBack(h, took).steps.find((s) => s.key === 'PAY-15')?.why).toBe('Sam took it over on Dec 30');
    const unassigned = [issue('PAY-15', 'x', { assignee: null, histories: [history(lee, '2026-12-30T10:00:00.000Z', [assignItem(priya, null)])] })];
    expect(planTakeBack(h, unassigned).steps.find((s) => s.key === 'PAY-15')?.why).toBe('Lee unassigned it on Dec 30');
    const noHistory = [issue('PAY-15', 'x', { assignee: sam })];
    expect(planTakeBack(h, noHistory).steps.find((s) => s.key === 'PAY-15')?.why).toBe('Now with Sam');
    const nobody = [issue('PAY-15', 'x', { assignee: null })];
    expect(planTakeBack(h, nobody).steps.find((s) => s.key === 'PAY-15')?.why).toBe('Nobody is assigned now');
    expect(manu.accountId).toBe('u-manu');
  });
});
