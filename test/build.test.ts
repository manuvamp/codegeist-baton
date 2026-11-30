import { describe, expect, it } from 'vitest';
import { buildItems, issueFacts, keepPage } from '../src/core/build';
import type { JiraIssue } from '../src/core/raw';
import {
  acmeInput,
  acmeIssues,
  adf,
  arjun,
  change,
  comment,
  ctx,
  empty,
  history,
  issue,
  lee,
  manu,
  noDefault,
  page,
  person,
  priya,
} from './fixtures/gather/factory';

const OWNER = manu.accountId;
const build = (over: Partial<typeof empty>, c = ctx) => buildItems({ ...empty, ...over }, c);
const acme = (key: string) => acmeIssues.find((i) => i.key === key) as JiraIssue;
const longText = (n: number) => ('word '.repeat(n)).trim();

describe('issueFacts', () => {
  it('copies the plain facts and the people', () => {
    const f = issueFacts(
      issue('PROJ-12', {
        status: { name: 'In Review', statusCategory: { key: 'indeterminate' } },
        priority: { name: 'High' },
        duedate: '2026-12-27',
        issuetype: { name: 'Bug' },
        assignee: manu,
        reporter: null,
        updated: '2026-12-15T09:00:00.000Z',
      }),
      OWNER,
    );
    expect(f).toMatchObject({
      status: 'In Review',
      statusCategory: 'indeterminate',
      priority: 'High',
      dueDate: '2026-12-27',
      issueType: 'Bug',
      projectKey: 'PROJ',
      reporter: null,
      updated: '2026-12-15T09:00:00.000Z',
    });
    expect(f.assignee).toMatchObject({ accountId: 'u-manu', displayName: 'Manu Parasuraman' });
  });

  it('has no last activity, question or comments for an issue with no comments and no history', () => {
    const f = issueFacts(issue('A-1'), OWNER);
    expect(f.lastActivity).toBeUndefined();
    expect(f.lastQuestion).toBeUndefined();
    expect(f.recentComments).toBeUndefined();
  });

  it('uses the latest comment as the last activity when it is newer than the history', () => {
    const i = issue('A-1', {}, [comment(arjun, '2026-12-14T10:00:00.000Z', 'Done')], [history(priya, '2026-12-13T10:00:00.000Z', change('status', 'To Do', 'In Review'))]);
    expect(issueFacts(i, OWNER).lastActivity).toMatchObject({ by: { accountId: 'u-arjun' }, at: '2026-12-14T10:00:00.000Z', what: 'commented' });
  });

  it('uses the latest history entry when it is newer, and words the change plainly', () => {
    const c = [comment(arjun, '2026-12-10T10:00:00.000Z', 'Done')];
    const status = issue('A-1', {}, c, [history(priya, '2026-12-13T10:00:00.000Z', change('status', 'To Do', 'In Review'))]);
    expect(issueFacts(status, OWNER).lastActivity).toMatchObject({ by: { displayName: 'Priya Shah' }, what: 'changed status to In Review' });
    const assignee = issue('A-1', {}, c, [history(lee, '2026-12-13T10:00:00.000Z', change('assignee', 'Priya Shah', 'Arjun Mehta'))]);
    expect(issueFacts(assignee, OWNER).lastActivity?.what).toBe('assigned it to Arjun Mehta');
    const unassigned = issue('A-1', {}, c, [history(lee, '2026-12-13T10:00:00.000Z', change('assignee', 'Priya Shah', null))]);
    expect(issueFacts(unassigned, OWNER).lastActivity?.what).toBe('unassigned it');
    const due = issue('A-1', {}, c, [history(lee, '2026-12-13T10:00:00.000Z', change('duedate', null, '2027-01-02'))]);
    expect(issueFacts(due, OWNER, '2026-12-16').lastActivity?.what).toBe('changed the due date to Jan 2');
    const prio = issue('A-1', {}, c, [history(lee, '2026-12-13T10:00:00.000Z', change('priority', 'Medium', 'High'))]);
    expect(issueFacts(prio, OWNER).lastActivity?.what).toBe('changed priority to High');
  });

  it('prefers the status change when one history entry changed several fields', () => {
    const i = issue('A-1', {}, [], [history(lee, '2026-12-13T10:00:00.000Z', change('labels', null, 'x'), change('status', 'To Do', 'Done'))]);
    expect(issueFacts(i, OWNER).lastActivity?.what).toBe('changed status to Done');
  });

  it('prefers the comment when a comment and a history entry have the same time', () => {
    const t = '2026-12-13T10:00:00.000Z';
    const i = issue('A-1', {}, [comment(arjun, t, 'Moved it')], [history(arjun, t, change('status', 'To Do', 'Done'))]);
    expect(issueFacts(i, OWNER).lastActivity?.what).toBe('commented');
  });

  it('lists recent comments newest first, at most 5, each excerpt at most 300 characters', () => {
    const comments = Array.from({ length: 7 }, (_, n) => comment(n % 2 ? arjun : priya, `2026-12-0${n + 1}T10:00:00.000Z`, n === 6 ? longText(120) : `Comment ${n + 1}`));
    const f = issueFacts(issue('A-1', {}, comments), OWNER);
    expect(f.recentComments).toHaveLength(5);
    expect(f.recentComments?.map((c) => c.at.slice(0, 10))).toEqual(['2026-12-07', '2026-12-06', '2026-12-05', '2026-12-04', '2026-12-03']);
    expect(f.recentComments?.[0].excerpt.length).toBeLessThanOrEqual(300);
    expect(f.recentComments?.[0].excerpt.endsWith('…')).toBe(true);
    expect(f.recentComments?.[1].excerpt).toBe('Comment 6');
  });

  it('fills lastQuestion only when the issue is waiting on the owner', () => {
    const waiting = issue('A-1', {}, [comment(arjun, '2026-12-14T10:00:00.000Z', adf(manu, ' ping?'))]);
    expect(issueFacts(waiting, OWNER).lastQuestion).toMatchObject({ by: { displayName: 'Arjun Mehta' }, at: '2026-12-14T10:00:00.000Z' });
    expect(issueFacts(issue('A-1'), OWNER).lastQuestion).toBeUndefined();
  });

  it('lists unresolved blocks and blocked-by links with their summaries', () => {
    const f = issueFacts(acme('ACME-101'), OWNER);
    expect(f.blocks).toEqual([{ key: 'ACME-109', summary: 'Rate limiter returns 500s' }]);
    expect(f.blockedBy).toBeUndefined();
    expect(issueFacts(acme('ACME-109'), OWNER).blockedBy).toEqual([{ key: 'ACME-101', summary: 'Fix checkout timeout on mobile' }]);
    expect(issueFacts(acme('ACME-110'), OWNER).blocks).toBeUndefined(); // the blocked issue is resolved
  });
});

describe('buildItems: merging and kinds', () => {
  it('merges the same issue from assigned, waiting, due and approvals into one item with all sources and the approval signal', () => {
    const i = acme('ACME-102');
    const items = build({ assigned: [i], waiting: [i], due: [i], approvals: [i] });
    expect(items).toHaveLength(1);
    expect(items[0].id).toBe('issue:ACME-102');
    expect(items[0].kind).toBe('issue');
    expect(items[0].sources).toEqual(['jira_assigned', 'jira_waiting', 'jira_due', 'jsm_approval']);
    expect(items[0].signals.map((s) => s.type)).toEqual(['waiting_on_you', 'due_while_away', 'approval_pending']);
    expect(items[0].risk).toEqual({ score: 80, level: 'high' });
  });

  it('turns an approval that is not assigned to the owner into an approval item', () => {
    const [it] = build({ approvals: [acme('ACME-107')] });
    expect(it).toMatchObject({
      id: 'approval:ACME-107',
      kind: 'approval',
      key: 'ACME-107',
      sources: ['jsm_approval'],
      mode: 'none',
      include: true,
      url: 'https://acme.atlassian.net/browse/ACME-107',
      candidates: [],
    });
    expect(it.cover).toBeUndefined();
    expect(it.signals.map((s) => s.type)).toEqual(['approval_pending']);
    expect(it.risk).toEqual({ score: 25, level: 'medium' });
  });

  it('keeps an approval item even when the same issue also shows up as waiting or due, with those sources', () => {
    const i = issue('A-5', { assignee: lee, duedate: '2026-12-28' }, [comment(arjun, '2026-12-14T10:00:00.000Z', adf(manu, ' ping'))]);
    const items = build({ waiting: [i], due: [i], approvals: [i] });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: 'approval:A-5', kind: 'approval', sources: ['jira_waiting', 'jira_due', 'jsm_approval'] });
  });

  it('drops a "waiting" issue that is not waiting on the owner, but keeps it if another list has it', () => {
    const quiet = acme('ACME-109'); // the owner replied last
    expect(build({ waiting: [quiet] })).toEqual([]);
    const items = build({ assigned: [quiet], waiting: [quiet] });
    expect(items).toHaveLength(1);
    expect(items[0].sources).toEqual(['jira_assigned']);
  });

  it('skips issues that are already done', () => {
    const done = issue('A-1', { status: { name: 'Done', statusCategory: { key: 'done' } } });
    expect(build({ assigned: [done], approvals: [done] })).toEqual([]);
  });

  it('builds the item URL from the site URL and key, and copies the title', () => {
    const [it] = build({ assigned: [issue('PROJ-12', { summary: 'Ship it' })] });
    expect(it.url).toBe('https://acme.atlassian.net/browse/PROJ-12');
    expect(it.title).toBe('Ship it');
    expect(it.key).toBe('PROJ-12');
  });

  it('adds a state of play from the template to every item', () => {
    const [it] = build({ assigned: [issue('PROJ-12')] });
    expect(it.stateOfPlay.source).toBe('template');
    expect(it.stateOfPlay.stands.length).toBeGreaterThan(0);
  });
});

describe('buildItems: cover and mode defaults', () => {
  it('suggests the top candidate as cover and defaults to assign for the owner\'s own ticket', () => {
    const [it] = build({ assigned: [acme('ACME-101')] });
    expect(it.cover?.accountId).toBe('u-priya');
    expect(it.mode).toBe('assign');
    expect(it.include).toBe(true);
  });

  it('falls back to the default cover when there are no candidates, and to mode none with no cover at all', () => {
    const lonely = issue('A-1', { reporter: manu });
    expect(build({ assigned: [lonely] })[0]).toMatchObject({ cover: { accountId: 'u-lee' }, mode: 'assign' });
    const none = build({ assigned: [lonely] }, noDefault)[0];
    expect(none.cover).toBeUndefined();
    expect(none.mode).toBe('none');
  });

  it('never uses the owner as the default cover', () => {
    const [it] = build({ assigned: [issue('A-1', { reporter: manu })] }, { ...ctx, defaultCover: person(manu) });
    expect(it.cover).toBeUndefined();
    expect(it.mode).toBe('none');
  });

  it('only watches (does not reassign) a ticket that belongs to someone else, and does nothing if the cover is already the assignee', () => {
    const theirs = issue('A-1', { assignee: priya, reporter: manu, duedate: '2026-12-28' }, [comment(arjun, '2026-12-10T10:00:00.000Z', 'x')]);
    expect(build({ due: [theirs] })[0]).toMatchObject({ cover: { accountId: 'u-arjun' }, mode: 'watch' });
    const sameAsAssignee = issue('A-2', { assignee: lee, reporter: manu, duedate: '2026-12-28' });
    expect(build({ due: [sameAsAssignee] })[0]).toMatchObject({ cover: { accountId: 'u-lee' }, mode: 'none' });
  });
});

describe('buildItems: pages', () => {
  const edit = (who: typeof lee, at: string) => ({ person: person(who), at });

  it('keeps an owned page with open comments', () => {
    const items = build({ pages: [page('1', { openFooterComments: 1 })] });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id: 'page:1', kind: 'page', pageId: '1', mode: 'comment', include: true, sources: ['confluence_page'] });
    expect(items[0].key).toBeUndefined();
    expect(items[0].facts.openComments).toBe(1);
  });

  it('keeps a page the owner created (authorId) when someone else edited it in the last 14 days', () => {
    const p = page('2', { ownerId: undefined, authorId: OWNER, recentEditors: [edit(priya, '2026-12-10T10:00:00.000Z')] });
    expect(build({ pages: [p] }).map((i) => i.id)).toEqual(['page:2']);
  });

  it('drops a page owned by someone else, even with open comments', () => {
    expect(build({ pages: [page('3', { ownerId: 'u-priya', authorId: 'u-priya', openFooterComments: 5 })] })).toEqual([]);
  });

  it('drops an owned page with no open comments and no recent edits by others', () => {
    expect(build({ pages: [page('4')] })).toEqual([]);
    const ownEdit = page('5', { lastEditedBy: person(manu), lastEditedAt: '2026-12-15T10:00:00.000Z' });
    expect(build({ pages: [ownEdit] })).toEqual([]);
    const oldEdit = page('6', { recentEditors: [edit(lee, '2026-12-01T10:00:00.000Z')] });
    expect(build({ pages: [oldEdit] })).toEqual([]);
  });

  it('exposes the keep rule', () => {
    expect(keepPage(page('1', { openInlineComments: 2 }), ctx)).toBe(true);
    expect(keepPage(page('1'), ctx)).toBe(false);
  });

  it('lists the page tasks that belong to the owner (or to nobody) in facts.openTasks', () => {
    const p = page('7', {
      openFooterComments: 1,
      tasks: [
        { id: 'a', text: 'Update the rota', due: '2026-12-22', assigneeId: OWNER },
        { id: 'b', text: 'Not mine', assigneeId: 'u-priya' },
        { id: 'c', text: 'Unassigned' },
      ],
    });
    const [it] = build({ pages: [p] });
    expect(it.facts.openTasks).toEqual([{ id: 'a', text: 'Update the rota', due: '2026-12-22' }, { id: 'c', text: 'Unassigned' }]);
    expect(it.sources).toEqual(['confluence_page', 'confluence_task']);
  });

  it('uses the page URL, space and last editor, and suggests the last editors as cover', () => {
    const p = page('8', {
      url: 'https://acme.atlassian.net/wiki/spaces/ENG/pages/8/Runbook',
      openInlineComments: 1,
      lastEditedBy: person(priya),
      lastEditedAt: '2026-12-12T10:00:00.000Z',
      recentEditors: [edit(priya, '2026-12-12T10:00:00.000Z')],
    });
    const [it] = build({ pages: [p] }, noDefault);
    expect(it.url).toBe('https://acme.atlassian.net/wiki/spaces/ENG/pages/8/Runbook');
    expect(it.facts).toMatchObject({ spaceKey: 'ENG', lastEditedBy: { displayName: 'Priya Shah' }, lastEditedAt: '2026-12-12T10:00:00.000Z' });
    expect(it.cover?.accountId).toBe('u-priya');
    expect(it.signals.map((s) => s.type)).toEqual(['page_open_comments', 'page_recent_edits']);
  });
});

describe('buildItems: sorting', () => {
  it('sorts by score desc, then due date asc (no due date last), then key in natural order', () => {
    const inProgress = { status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } } };
    const mk = (key: string, duedate?: string) => issue(key, { ...inProgress, duedate }); // 10 points each; dates are after the leave
    const items = build({
      assigned: [mk('A-10'), mk('A-1', '2027-03-01'), mk('A-9'), mk('A-3'), mk('A-2', '2027-02-01'), issue('A-0', { ...inProgress, priority: { name: 'Highest' } })],
    });
    expect(items.map((i) => i.key)).toEqual(['A-0', 'A-2', 'A-1', 'A-3', 'A-9', 'A-10']);
  });

  it('does not change the order of the input lists', () => {
    const assigned = [acme('ACME-104'), acme('ACME-101')];
    build({ assigned });
    expect(assigned.map((i) => i.key)).toEqual(['ACME-104', 'ACME-101']);
  });
});

describe('buildItems: the Acme run', () => {
  const items = buildItems(acmeInput, ctx);
  const get = (id: string) => items.find((i) => i.id === id)!;
  const reasons = (id: string) => get(id).signals.map((s) => s.reason);
  const covers = (id: string) => get(id).candidates.map((c) => `${c.person.displayName} (${c.score})`);

  it('ranks the work in a believable order and leaves out what does not belong', () => {
    expect(items.map((i) => i.id)).toEqual([
      'issue:ACME-101',
      'issue:ACME-105',
      'issue:ACME-102',
      'issue:ACME-103',
      'issue:ACME-110',
      'approval:ACME-107',
      'page:5001',
      'issue:ACME-108',
      'page:5002',
      'issue:ACME-106',
      'issue:ACME-104',
    ]);
    // ACME-109 was only in "waiting" and the owner had already replied; page 5003 belongs to Priya.
    expect(items.some((i) => i.key === 'ACME-109' || i.pageId === '5003')).toBe(false);
  });

  it('gives each item the score and level the design calls for', () => {
    expect(items.map((i) => [i.risk.score, i.risk.level])).toEqual([
      [105, 'high'],
      [85, 'high'],
      [80, 'high'],
      [35, 'medium'],
      [30, 'medium'],
      [25, 'medium'],
      [15, 'low'],
      [10, 'low'],
      [5, 'low'],
      [0, 'low'],
      [0, 'low'],
    ]);
  });

  it('explains the top signals in plain words', () => {
    expect(reasons('issue:ACME-101')).toEqual([
      'Arjun Mehta asked you something on Dec 14',
      'Overdue since Dec 14',
      'Highest priority',
      'Blocks ACME-109',
      'In progress',
    ]);
    expect(reasons('issue:ACME-105')).toEqual([
      'Priya Shah asked you something on Dec 15',
      'Due Jan 2, while you are away',
      'Critical priority',
      'In progress',
    ]);
    expect(reasons('issue:ACME-102')).toEqual(['Priya Shah asked you something on Dec 15', 'Due Dec 28, while you are away', 'Your approval is pending']);
    expect(reasons('issue:ACME-103')).toEqual(['Due Dec 21, before you go', 'High priority', 'In progress']);
    expect(reasons('issue:ACME-110')).toEqual(['Overdue since Dec 10', 'High priority', 'Quiet for 36 days']);
    expect(reasons('issue:ACME-104')).toEqual(['Quiet for 57 days']); // the owner already answered Priya
    expect(reasons('page:5001')).toEqual(['3 open comments on your page', 'Edited by Lee Wong on Dec 14']);
    expect(reasons('page:5002')).toEqual(['Edited by Priya Shah on Dec 10']);
  });

  it('suggests covers, leaving out the owner, the app account and the inactive user', () => {
    expect(covers('issue:ACME-101')).toEqual(['Priya Shah (6)', 'Lee Wong (3)', 'Arjun Mehta (2)']);
    expect(covers('issue:ACME-102')).toEqual(['Arjun Mehta (4)', 'Priya Shah (2)', 'Lee Wong (2)']);
    expect(covers('issue:ACME-103')).toEqual(['Lee Wong (3)']);
    expect(covers('issue:ACME-104')).toEqual(['Priya Shah (3)', 'Lee Wong (2)']);
    expect(covers('issue:ACME-105')).toEqual(['Arjun Mehta (4)', 'Priya Shah (2)', 'Lee Wong (2)']);
    expect(covers('issue:ACME-106')).toEqual(['Lee Wong (2)']); // Sam Old is inactive, the deploy bot is an app
    expect(covers('page:5001')).toEqual(['Lee Wong (5)', 'Priya Shah (3)']);
    expect(covers('page:5002')).toEqual(['Priya Shah (3)', 'Lee Wong (2)']);
    expect(get('approval:ACME-107').cover).toBeUndefined();
    const everyone = items.flatMap((i) => i.candidates.map((c) => c.person.accountId));
    expect(everyone).not.toContain('u-manu');
    expect(everyone).not.toContain('u-bot');
    expect(everyone).not.toContain('u-sam');
  });

  it('sets the suggested cover and the default mode', () => {
    expect(items.map((i) => [i.id, i.cover?.displayName, i.mode])).toEqual([
      ['issue:ACME-101', 'Priya Shah', 'assign'],
      ['issue:ACME-105', 'Arjun Mehta', 'watch'], // Priya's ticket: the cover only watches
      ['issue:ACME-102', 'Arjun Mehta', 'assign'],
      ['issue:ACME-103', 'Lee Wong', 'assign'],
      ['issue:ACME-110', 'Lee Wong', 'assign'],
      ['approval:ACME-107', undefined, 'none'],
      ['page:5001', 'Lee Wong', 'comment'],
      ['issue:ACME-108', 'Lee Wong', 'assign'],
      ['page:5002', 'Priya Shah', 'comment'],
      ['issue:ACME-106', 'Lee Wong', 'assign'],
      ['issue:ACME-104', 'Priya Shah', 'assign'],
    ]);
    expect(items.every((i) => i.include)).toBe(true);
  });

  it('merges ACME-102 from four lists and ACME-105 from two', () => {
    expect(get('issue:ACME-102').sources).toEqual(['jira_assigned', 'jira_waiting', 'jira_due', 'jsm_approval']);
    expect(get('issue:ACME-105').sources).toEqual(['jira_waiting', 'jira_due']);
    expect(get('page:5001').sources).toEqual(['confluence_page', 'confluence_task']);
  });

  it('fills the facts an agent needs', () => {
    const f = get('issue:ACME-101').facts;
    expect(f.lastQuestion).toMatchObject({ by: { displayName: 'Arjun Mehta' }, excerpt: '@Manu Parasuraman, can you confirm the retry limit we agreed for payments?' });
    expect(f.lastActivity).toMatchObject({ what: 'commented', by: { displayName: 'Arjun Mehta' } });
    expect(f.recentComments?.map((c) => c.by.displayName)).toEqual(['Arjun Mehta', 'Priya Shah']);
    expect(f.blocks).toEqual([{ key: 'ACME-109', summary: 'Rate limiter returns 500s' }]);
    expect(get('issue:ACME-102').facts.lastQuestion?.excerpt).toBe('@Manu Parasuraman could you review the new section before you go?');
    expect(get('issue:ACME-103').facts.lastActivity).toMatchObject({ what: 'changed status to In Progress', by: { displayName: 'Manu Parasuraman' } });
    expect(get('page:5001').facts.openTasks).toEqual([{ id: 't1', text: 'Update the on-call rota', due: '2026-12-22' }]);
    expect(get('page:5001').url).toBe('https://acme.atlassian.net/wiki/spaces/ENG/pages/5001/Payments+runbook');
  });

  it('gives every item a template state of play with short lines', () => {
    for (const it of items) {
      expect(it.stateOfPlay.source).toBe('template');
      for (const line of [it.stateOfPlay.stands, it.stateOfPlay.waitingOn, it.stateOfPlay.next]) {
        expect(line.length).toBeGreaterThan(0);
        expect(line.length).toBeLessThan(140);
      }
    }
    expect(get('issue:ACME-101').stateOfPlay.next).toBe("Answer Arjun Mehta's question, or ask Priya Shah to.");
  });

  it('is deterministic and does not mutate its input', () => {
    const before = JSON.stringify(acmeInput);
    expect(buildItems(acmeInput, ctx)).toEqual(items);
    expect(JSON.stringify(acmeInput)).toBe(before);
  });
});

describe('issueFacts: restricted comments', () => {
  it('never quotes a restricted comment or JSM internal note in recentComments or lastQuestion', () => {
    const open = comment(priya, '2026-12-10T10:00:00.000Z', 'Public note');
    const internal = { ...comment(lee, '2026-12-12T10:00:00.000Z', 'Internal note'), jsdPublic: false };
    const restricted = { ...comment(arjun, '2026-12-14T10:00:00.000Z', adf(manu, ' secret ping?')), visibility: { type: 'group', value: 'admins' } };
    const f = issueFacts(issue('A-1', {}, [open, internal, restricted]), OWNER);
    expect(f.recentComments?.map((c) => c.excerpt)).toEqual(['Public note']);
    expect(f.lastQuestion).toBeUndefined();
  });
});

describe('buildItems: demo data loaded', () => {
  const demoCtx = { ...ctx, demo: { pageId: 'p-demo' } };
  const demoIssue = issue('DEMO-1', { labels: ['baton-demo'] });
  const other = issue('REAL-1');
  const include = (c: typeof ctx, input: typeof empty) => Object.fromEntries(buildItems(input, c).map((i) => [i.id, i.include]));

  it('starts only the demo issues and the demo page included', () => {
    const demoPage = page('p-demo', { openFooterComments: 1 });
    const otherPage = page('p-other', { openFooterComments: 1 });
    const got = include(demoCtx, { ...empty, assigned: [demoIssue, other], pages: [demoPage, otherPage] });
    expect(got['issue:DEMO-1']).toBe(true);
    expect(got['issue:REAL-1']).toBe(false);
    expect(got['page:p-demo']).toBe(true);
    expect(got['page:p-other']).toBe(false);
  });

  it('includes everything when no demo set is loaded, or when no demo item was gathered', () => {
    expect(include(ctx, { ...empty, assigned: [demoIssue, other] })).toEqual({ 'issue:DEMO-1': true, 'issue:REAL-1': true });
    expect(include(demoCtx, { ...empty, assigned: [other] })).toEqual({ 'issue:REAL-1': true });
  });
});
