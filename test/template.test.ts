import { describe, expect, it } from 'vitest';
import { buildItems } from '../src/core/build';
import { templateStateOfPlay } from '../src/core/template';
import type { JiraIssue, RawPage } from '../src/core/raw';
import type { GatherContext } from '../src/core/signals';
import type { WorkItem } from '../src/core/types';
import { acmeIssues, acmePages, adf, arjun, change, comment, ctx, empty, history, issue, manu, noDefault, page, person, priya } from './fixtures/gather/factory';

function itemFor(i: JiraIssue, c: GatherContext = ctx, extra: Partial<typeof empty> = {}): Omit<WorkItem, 'stateOfPlay'> {
  const { stateOfPlay: _drop, ...rest } = buildItems({ ...empty, assigned: [i], ...extra }, c)[0];
  return rest;
}
const sop = (i: JiraIssue, c: GatherContext = ctx) => templateStateOfPlay(itemFor(i, c), c);
const acme = (key: string) => acmeIssues.find((i) => i.key === key) as JiraIssue;

describe('templateStateOfPlay: issues', () => {
  it('writes three plain lines for an overdue issue with a question to the owner', () => {
    const s = sop(acme('ACME-101'));
    expect(s.stands).toBe('In Progress. Last update 2 days ago by Arjun Mehta. Overdue since Dec 14.');
    expect(s.waitingOn).toBe('Arjun Mehta asked you on Dec 14: "@Manu Parasuraman, can you confirm the retry limit we agreed for payments?"');
    expect(s.next).toBe("Answer Arjun Mehta's question, or ask Priya Shah to.");
    expect(s.source).toBe('template');
    expect(s.updatedAt).toBe(ctx.now);
  });

  it('does not suggest the asker as the person to ask', () => {
    const i = issue('A-1', { reporter: arjun }, [comment(arjun, '2026-12-14T10:00:00.000Z', adf(manu, ' ping'))]);
    const c = { ...ctx, defaultCover: person(arjun) };
    expect(sop(i, c).next).toBe("Answer Arjun Mehta's question.");
  });

  it('describes an issue due while away and suggests the cover finishes it', () => {
    const s = sop(issue('A-1', { duedate: '2026-12-27' }, [], [history(priya, '2026-12-13T09:00:00.000Z', change('status', 'To Do', 'In Progress'))]));
    expect(s.stands).toBe('To Do. Last update 3 days ago by Priya Shah. Due Dec 27, while you are away.');
    expect(s.waitingOn).toBe('Nothing is blocking it.');
    expect(s.next).toBe('Ask Lee Wong to finish it by Dec 27, or move the date.');
  });

  it('suggests a decision for an overdue issue', () => {
    expect(sop(issue('A-1', { duedate: '2026-12-10' })).next).toBe('Decide: move the due date, or ask Lee Wong to finish it.');
  });

  it('falls back to the updated date when there is no comment or history, and says "yesterday"', () => {
    const s = sop(issue('A-1'));
    expect(s.stands).toBe('To Do. Last update yesterday.');
    expect(s.next).toBe('Ask Lee Wong to keep it moving.');
  });

  it('names the issue it blocks as the main blocker', () => {
    const link = {
      type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
      outwardIssue: { key: 'PROJ-9', fields: { summary: 'Rate limiter returns 500s', status: { statusCategory: { key: 'new' } } } },
    };
    const s = sop(issue('A-1', { issuelinks: [link] }));
    expect(s.waitingOn).toBe('It blocks PROJ-9 (Rate limiter returns 500s).');
    expect(s.next).toBe('Tell Lee Wong that PROJ-9 is waiting on this.');
  });

  it('says what it is waiting for when another issue blocks it', () => {
    const link = {
      type: { name: 'Blocks', inward: 'is blocked by', outward: 'blocks' },
      inwardIssue: { key: 'PROJ-2', fields: { summary: 'Fix', status: { statusCategory: { key: 'indeterminate' } } } },
    };
    expect(sop(issue('A-1', { issuelinks: [link] })).waitingOn).toBe('It is waiting for PROJ-2 to be finished.');
  });

  it('asks the owner to pick someone when there is no cover at all', () => {
    const s = sop(issue('A-1', { reporter: null }), noDefault);
    expect(s.next).toBe('Pick someone to keep it moving.');
  });

  it('keeps every line under 140 characters, even for a very long question and long names', () => {
    const longName = { accountId: 'u-long', displayName: 'Bartholomew Maximilian Featherstonehaugh-Cholmondeley', accountType: 'atlassian', active: true };
    const text = 'Can you check ' + 'the very long migration plan for the billing service '.repeat(12) + 'and tell me?';
    const i = issue('A-1', { duedate: '2026-12-27', assignee: { ...longName } }, [comment(longName, '2026-12-14T10:00:00.000Z', adf(manu, ' ' + text))]);
    const s = sop(i);
    for (const line of [s.stands, s.waitingOn, s.next]) {
      expect(line.length).toBeLessThanOrEqual(140);
      expect(line.length).toBeGreaterThan(0);
    }
  });
});

describe('templateStateOfPlay: approvals and pages', () => {
  it('describes an approval that cannot be handed over', () => {
    const inv = acme('ACME-107');
    const item = buildItems({ ...empty, approvals: [inv] }, ctx)[0];
    expect(item.kind).toBe('approval');
    expect(item.stateOfPlay.stands).toBe('Waiting for approval. Your approval is pending. Last update yesterday.');
    expect(item.stateOfPlay.waitingOn).toBe('Your approval is pending. Baton cannot hand approvals over.');
    expect(item.stateOfPlay.next).toBe('Approve or decline it in Jira before you go.');
  });

  it('describes a page with open comments', () => {
    const item = buildItems({ ...empty, pages: [acmePages[0]] }, ctx)[0];
    expect(item.stateOfPlay.stands).toBe('Page in the ENG space. Last edited by Lee Wong on Dec 14.');
    expect(item.stateOfPlay.waitingOn).toBe('3 open comments on the page, newest from Lee Wong.');
    expect(item.stateOfPlay.next).toBe('Reply to the open comments, or ask Lee Wong to.');
  });

  it('describes a page with only open tasks and recent edits', () => {
    const p: RawPage = page('9', {
      lastEditedBy: person(priya),
      lastEditedAt: '2026-12-15T10:00:00.000Z',
      recentEditors: [{ person: person(priya), at: '2026-12-15T10:00:00.000Z' }],
      tasks: [{ id: 't', text: 'Fix the diagram' }],
    });
    const item = buildItems({ ...empty, pages: [p] }, noDefault)[0];
    expect(item.stateOfPlay.waitingOn).toBe('1 task on the page is still open.');
    expect(item.stateOfPlay.next).toBe('Tell Priya Shah where this page stands.');
  });

  it('works for every item in the Acme fixture without jargon-length lines', () => {
    const all = buildItems(
      { assigned: acmeIssues, waiting: acmeIssues, due: acmeIssues, approvals: [acme('ACME-107')], pages: acmePages },
      ctx,
    );
    for (const it of all) {
      for (const line of [it.stateOfPlay.stands, it.stateOfPlay.waitingOn, it.stateOfPlay.next]) {
        expect(line.length).toBeGreaterThan(0);
        expect(line.length).toBeLessThanOrEqual(140);
      }
    }
  });
});

describe('templateStateOfPlay is pure', () => {
  it('gives the same answer twice and does not change the item', () => {
    const item = itemFor(acme('ACME-101'));
    const copy = JSON.parse(JSON.stringify(item));
    expect(templateStateOfPlay(item, ctx)).toEqual(templateStateOfPlay(item, ctx));
    expect(item).toEqual(copy);
  });
});

describe('templateStateOfPlay: generic demo actor and one-user sites', () => {
  const demoAsk = (who = 'a colleague') => {
    const i = issue('A-1', { reporter: arjun }, [comment({ ...arjun, accountId: 'app-1', displayName: 'Baton', accountType: 'app' } as never, '2026-12-14T10:00:00.000Z', adf(`Demo: (on behalf of ${who}) `, manu, ' Can you confirm the date?'))]);
    return i;
  };

  it('does not capitalise or possess a generic "a colleague (demo)" mid-sentence', () => {
    const s = sop(demoAsk(), noDefault);
    expect(s.waitingOn).toMatch(/^A colleague \(demo\) asked you on Dec 14: /);
    expect(s.next).toBe('Answer the question from a colleague (demo), or ask Arjun Mehta to.');
  });

  it('keeps the possessive for a named demo colleague', () => {
    expect(sop(demoAsk('Ryan Lee'), noDefault).next).toBe("Answer Ryan Lee (demo)'s question, or ask Arjun Mehta to.");
  });

  it('on a one-user site never says "pick someone"', () => {
    const alone = { ...noDefault, alone: true };
    expect(sop(issue('A-1', { reporter: null }), alone).next).toBe("Keep it moving yourself when you're back, or pick a cover later.");
    expect(sop(issue('A-1', { reporter: null }), { ...alone, end: undefined }).next).toBe('Keep it moving yourself, or pick a cover later.');
    expect(sop(issue('A-1', { duedate: '2026-12-10', reporter: null }), alone).next).toBe('Decide: move the due date, or finish it yourself.');
  });
});
