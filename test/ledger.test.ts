import { describe, expect, it } from 'vitest';
import { dedupeEntries, demoActor, eventToEntries, historyToEntries } from '../src/core/ledger';
import type { JiraEvent } from '../src/core/raw';
import type { LedgerEntry } from '../src/core/types';
import { adf, arjun, comment, history, issue, ju, lee, manu, men, priya, sam, scenarioHandover, txt } from './fixtures/recap/scenario';

const h = scenarioHandover();
const TS = Date.parse('2026-12-28T10:00:00.000Z');

const updated = (items: JiraEvent['changelog'] extends infer C ? (C extends { items: infer I } ? I : never) : never, extra: Partial<JiraEvent> = {}): JiraEvent => ({
  eventType: 'avi:jira:updated:issue',
  issue: { id: '12', key: 'PAY-12', fields: { status: { name: 'In Review', statusCategory: { key: 'indeterminate' } } } },
  atlassianId: 'u-priya',
  changelog: { items },
  timestamp: TS,
  ...extra,
});

describe('eventToEntries', () => {
  it('ignores issues that are not in the handover, and excluded ones', () => {
    expect(eventToEntries({ ...updated([{ field: 'status', fromString: 'A', toString: 'B' }]), issue: { id: '9', key: 'OPS-9' } }, h)).toEqual([]);
    expect(eventToEntries({ ...updated([{ field: 'status', fromString: 'A', toString: 'B' }]), issue: { id: '33', key: 'PAY-33' } }, h).length).toBe(1);
    expect(eventToEntries({ ...updated([]), issue: { id: '7', key: 'PAY-7' } }, h)).toEqual([]); // approval, not an issue item
  });

  it('maps a status change and names the actor from the handover', () => {
    expect(eventToEntries(updated([{ field: 'status', fromString: 'In Progress', toString: 'In Review' }]), h)).toEqual([
      { handoverId: 'h1', issueKey: 'PAY-12', type: 'status_changed', at: '2026-12-28T10:00:00.000Z', actor: priya, from: 'In Progress', to: 'In Review' },
    ]);
  });

  it('prefers event.user with its display name', () => {
    const [e] = eventToEntries(updated([{ field: 'priority', fromString: 'High', toString: 'Highest' }], { user: { accountId: 'u-x', displayName: 'Xi Lin' } }), h);
    expect(e).toMatchObject({ type: 'priority_changed', actor: { accountId: 'u-x', displayName: 'Xi Lin' }, from: 'High', to: 'Highest' });
  });

  it('keeps an unknown actor id with an empty name', () => {
    const [e] = eventToEntries(updated([{ field: 'priority', toString: 'Low' }], { atlassianId: 'u-unknown' }), h);
    expect(e.actor).toEqual({ accountId: 'u-unknown', displayName: '' });
  });

  it('turns a move to a Done-category status into resolved', () => {
    const ev = updated([{ field: 'status', fromString: 'In Review', toString: 'Shipped to prod' }], {
      issue: { id: '12', key: 'PAY-12', fields: { status: { name: 'Shipped to prod', statusCategory: { key: 'done' } } } },
    });
    expect(eventToEntries(ev, h).map((e) => [e.type, e.from, e.to])).toEqual([['resolved', 'In Review', 'Shipped to prod']]);
  });

  it('status plus resolution set gives one resolved entry', () => {
    const ev = updated([
      { field: 'status', fromString: 'In Progress', toString: 'Done' },
      { field: 'resolution', to: '10000', toString: 'Done' },
    ]);
    expect(eventToEntries(ev, h).map((e) => e.type)).toEqual(['resolved']);
  });

  it('resolution cleared, or leaving a Done-like status, gives reopened', () => {
    expect(eventToEntries(updated([{ field: 'resolution', from: '10000', fromString: 'Done', to: null, toString: null }]), h).map((e) => e.type)).toEqual(['reopened']);
    expect(eventToEntries(updated([{ field: 'status', fromString: 'Closed', toString: 'In Progress' }]), h).map((e) => e.type)).toEqual(['reopened']);
  });

  it('maps assignee, due date and priority changes together', () => {
    const out = eventToEntries(
      updated([
        { field: 'assignee', from: 'u-priya', fromString: 'Priya Sharma', to: 'u-sam', toString: 'Sam Ortiz' },
        { field: 'duedate', from: '2026-12-27', fromString: '2026-12-27 00:00:00.0', to: '2027-01-08', toString: '2027-01-08 00:00:00.0' },
        { field: 'priority', fromString: 'Medium', toString: 'High' },
        { field: 'labels', toString: 'x' },
      ]),
      h,
    );
    expect(out.map((e) => [e.type, e.from, e.to])).toEqual([
      ['assignee_changed', 'Priya Sharma', 'Sam Ortiz'],
      ['due_changed', '2026-12-27', '2027-01-08'],
      ['priority_changed', 'Medium', 'High'],
    ]);
    expect(out[0].toId).toBe('u-sam');
  });

  it('maps an assigned event without a changelog from the issue fields', () => {
    const ev: JiraEvent = { eventType: 'avi:jira:assigned:issue', issue: { id: '12', key: 'PAY-12', fields: { assignee: ju(manu) } }, atlassianId: 'u-lee', timestamp: TS };
    expect(eventToEntries(ev, h)).toEqual([
      { handoverId: 'h1', issueKey: 'PAY-12', type: 'assignee_changed', at: '2026-12-28T10:00:00.000Z', actor: lee, to: 'Manu Parasuraman', toId: 'u-manu' },
    ]);
  });

  it('maps a comment that mentions the owner, with the author and an excerpt', () => {
    const ev: JiraEvent = {
      eventType: 'avi:jira:commented:issue',
      issue: { id: '12', key: 'PAY-12' },
      atlassianId: 'u-arjun',
      comment: { id: 'c1', author: ju(arjun), created: '2026-12-28T09:59:00.000Z', body: adf(men(manu), txt(' can you check the ' + 'very '.repeat(80) + 'long note?')) },
      timestamp: TS,
    };
    const [e] = eventToEntries(ev, h);
    expect(e).toMatchObject({ type: 'commented', actor: arjun, mentionsOwner: true, at: '2026-12-28T09:59:00.000Z' });
    expect(e.excerpt!.startsWith('@Manu can you check')).toBe(true);
    expect(e.excerpt!.length).toBeLessThanOrEqual(300);
  });

  it('a comment without a mention, in wiki text, still maps', () => {
    const ev: JiraEvent = { eventType: 'avi:jira:commented:issue', issue: { id: '12', key: 'PAY-12' }, user: { accountId: 'u-lee' }, comment: { id: 'c2', body: 'Ping [~accountid:u-manu]' } };
    const [e] = eventToEntries(ev, h);
    expect(e).toMatchObject({ type: 'commented', actor: lee, mentionsOwner: true, excerpt: 'Ping [~accountid:u-manu]', at: '' });
  });
});

describe('historyToEntries', () => {
  it('returns entries after passedAt only, sorted, with comments', () => {
    const is = issue('PAY-15', 'x', {
      status: 'Accepted',
      cat: 'done',
      comments: [
        comment(arjun, '2026-12-20T10:00:00.000Z', 'before the handover'),
        comment(lee, '2027-01-02T10:00:00.000Z', adf(men(manu), txt(' limits?'))),
      ],
      histories: [
        history(priya, '2026-12-21T10:00:00.000Z', [{ field: 'status', fromString: 'To Do', toString: 'In Progress' }]),
        history(priya, '2027-01-03T10:00:00.000Z', [{ field: 'status', fromString: 'Review', toString: 'Accepted' }]),
        history(priya, '2026-12-24T10:00:00.000Z', [{ field: 'status', fromString: 'In Progress', toString: 'Review' }]),
      ],
    });
    const out = historyToEntries(is, h);
    expect(out.map((e) => [e.type, e.to ?? e.excerpt, e.at.slice(0, 10)])).toEqual([
      ['status_changed', 'Review', '2026-12-24'],
      ['commented', '@Manu limits?', '2027-01-02'],
      ['resolved', 'Accepted', '2027-01-03'], // last status change, issue now in Done category
    ]);
    expect(out[1].mentionsOwner).toBe(true);
    expect(out[0].actor).toEqual({ accountId: 'u-priya', displayName: 'Priya Sharma' });
  });

  it('returns nothing before the baton is passed, or for unrelated issues', () => {
    expect(historyToEntries(issue('PAY-15', 'x', { comments: [comment(lee, '2027-01-02T10:00:00.000Z', 'hi')] }), { ...h, passedAt: undefined })).toEqual([]);
    expect(historyToEntries(issue('OPS-1', 'x', { comments: [comment(lee, '2027-01-02T10:00:00.000Z', 'hi')] }), h)).toEqual([]);
  });
});

describe('dedupeEntries', () => {
  const e = (o: Partial<LedgerEntry>): LedgerEntry => ({ handoverId: 'h1', issueKey: 'PAY-12', type: 'status_changed', at: '2026-12-28T10:00:00.000Z', ...o });

  it('collapses the same event seen twice within 2 minutes, keeping the richer copy', () => {
    const out = dedupeEntries([
      e({ at: '2026-12-28T10:01:30.000Z', to: 'Done' }),
      e({ actor: priya, from: 'In Progress', to: 'Done' }),
    ]);
    expect(out).toEqual([e({ actor: priya, from: 'In Progress', to: 'Done' })]);
  });

  it('borrows the actor name when the richer copy lacks it', () => {
    const out = dedupeEntries([e({ actor: priya, to: 'Done' }), e({ at: '2026-12-28T10:00:20.000Z', actor: { accountId: 'u-priya', displayName: '' }, from: 'A', to: 'Done' })]);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ actor: priya, from: 'A', to: 'Done' });
  });

  it('keeps events more than 2 minutes apart, by different people, or with different changes', () => {
    expect(dedupeEntries([e({}), e({ at: '2026-12-28T10:02:01.000Z' })])).toHaveLength(2);
    expect(dedupeEntries([e({ type: 'commented', actor: priya, excerpt: 'a' }), e({ type: 'commented', actor: sam, excerpt: 'a' })])).toHaveLength(2);
    expect(dedupeEntries([e({ to: 'Review' }), e({ to: 'QA' })])).toHaveLength(2);
    expect(dedupeEntries([e({ type: 'commented', excerpt: 'first comment' }), e({ type: 'commented', excerpt: 'second comment' })])).toHaveLength(2);
    expect(dedupeEntries([e({}), e({ issueKey: 'PAY-15' }), e({ type: 'commented' })])).toHaveLength(3);
  });

  it('treats a truncated excerpt as the same comment and sorts by time', () => {
    const long = 'x'.repeat(100);
    const out = dedupeEntries([
      e({ type: 'commented', at: '2026-12-29T10:00:00.000Z', excerpt: long }),
      e({ type: 'commented', at: '2026-12-29T10:00:05.000Z', excerpt: long.slice(0, 70) + '…', actor: priya }),
      e({ at: '2026-12-27T10:00:00.000Z' }),
    ]);
    expect(out.map((x) => x.type)).toEqual(['status_changed', 'commented']);
  });
});

describe('demoActor', () => {
  it('names the colleague of a Baton demo comment, keeping the account id', () => {
    const app = { accountId: 'app-1', displayName: 'Baton' };
    expect(demoActor(app, 'Demo: (on behalf of Ryan Lee) Agreed: 3 retries.')).toEqual({ accountId: 'app-1', displayName: 'Ryan Lee (demo)' });
    expect(demoActor(app, 'Agreed: 3 retries.')).toBe(app);
  });
});

describe('comment events without author names', () => {
  it('names a comment author known to the handover when the event carries only the accountId', () => {
    const ev: JiraEvent = { eventType: 'avi:jira:commented:issue', issue: { id: '12', key: 'PAY-12' }, atlassianId: 'u-manu', comment: { id: 'c9', author: { accountId: 'u-manu' } as any, body: 'Checklist owner confirmed.' } };
    const [e] = eventToEntries(ev, h);
    expect(e.actor).toEqual({ accountId: 'u-manu', displayName: 'Manu Parasuraman' });
  });
  it('an unknown author gets an empty name, never undefined', () => {
    const ev: JiraEvent = { eventType: 'avi:jira:commented:issue', issue: { id: '12', key: 'PAY-12' }, comment: { id: 'c10', author: { accountId: 'u-x' } as any, body: 'Hi' } };
    const [e] = eventToEntries(ev, h);
    expect(e.actor?.displayName).toBe('');
  });
});

describe('restricted comments', () => {
  it('records that someone commented but never the text or a mention, for visibility-restricted comments and JSM internal notes', () => {
    const body = adf(men(manu), txt(' salary review numbers attached'));
    const restricted: JiraEvent = {
      eventType: 'avi:jira:commented:issue',
      issue: { id: '12', key: 'PAY-12' },
      atlassianId: 'u-arjun',
      comment: { id: 'c9', author: ju(arjun), created: '2026-12-28T09:59:00.000Z', body, visibility: { type: 'role', value: 'Administrators' } },
      timestamp: TS,
    };
    const [e] = eventToEntries(restricted, h);
    expect(e).toMatchObject({ type: 'commented', actor: arjun });
    expect(e.excerpt).toBeUndefined();
    expect(e.mentionsOwner).toBeUndefined();

    const internal = { ...comment(lee, '2027-01-02T10:00:00.000Z', body), jsdPublic: false };
    const [hist] = historyToEntries(issue('PAY-15', 'x', { comments: [internal] }), h);
    expect(hist).toMatchObject({ type: 'commented' });
    expect(hist.excerpt).toBeUndefined();
  });
});
