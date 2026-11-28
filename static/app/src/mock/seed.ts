// Seeded, realistic demo data for the mock backend. A product team at a fictional shop.
import type {
  CoverCandidate,
  Handover,
  ItemFacts,
  LedgerEntry,
  Person,
  Risk,
  Signal,
  SignalType,
  Source,
  StateOfPlay,
  WorkItem,
} from '../../../../src/core/types';

export const SITE = 'https://acme-product.atlassian.net';
export const TODAY = '2026-12-18';
export const NOW = '2026-12-18T09:30:00.000Z';

const av = (seed: string) => `avatar:${seed}`; // rendered as initials by the UI

export const MANU: Person = { accountId: 'u-manu', displayName: 'Manu Parasuraman', avatarUrl: av('manu') };
export const PRIYA: Person = { accountId: 'u-priya', displayName: 'Priya Shah', avatarUrl: av('priya') };
export const ARJUN: Person = { accountId: 'u-arjun', displayName: 'Arjun Mehta', avatarUrl: av('arjun') };
export const LEE: Person = { accountId: 'u-lee', displayName: 'Lee Wong', avatarUrl: av('lee') };
export const SAM: Person = { accountId: 'u-sam', displayName: 'Sam Okafor', avatarUrl: av('sam') };
export const DANA: Person = { accountId: 'u-dana', displayName: 'Dana Ruiz', avatarUrl: av('dana') };
export const MEI: Person = { accountId: 'u-mei', displayName: 'Mei Tanaka', avatarUrl: av('mei') };
export const PEOPLE = [PRIYA, ARJUN, LEE, SAM, DANA, MEI];

export function risk(signals: Signal[]): Risk {
  const score = Math.max(0, signals.reduce((s, x) => s + x.points, 0));
  return { score, level: score >= 50 ? 'high' : score >= 25 ? 'medium' : 'low' };
}

const sig = (type: SignalType, points: number, reason: string): Signal => ({ type, points, reason });
const cand = (person: Person, score: number, ...reasons: string[]): CoverCandidate => ({ person, score, reasons });
const sop = (stands: string, waitingOn: string, next: string): StateOfPlay => ({
  stands,
  waitingOn,
  next,
  source: 'template',
  updatedAt: NOW,
});

interface Spec {
  key?: string;
  pageId?: string;
  kind?: WorkItem['kind'];
  title: string;
  sources: Source[];
  facts: ItemFacts;
  signals: Signal[];
  candidates: CoverCandidate[];
  sop: StateOfPlay;
  mode?: WorkItem['mode'];
  coverTop?: boolean; // cover = top candidate instead of the default cover
}

function item(s: Spec, defaultCover: Person): WorkItem {
  const kind = s.kind ?? 'issue';
  const id = kind === 'page' ? `page:${s.pageId}` : kind === 'approval' ? `approval:${s.key}:1` : `issue:${s.key}`;
  const url = kind === 'page' ? `${SITE}/wiki/spaces/PROD/pages/${s.pageId}` : `${SITE}/browse/${s.key}`;
  const candidates = s.candidates.length ? s.candidates : [cand(defaultCover, 2, 'Your default cover')];
  return {
    id,
    kind,
    sources: s.sources,
    key: s.key,
    pageId: s.pageId,
    title: s.title,
    url,
    facts: s.facts,
    signals: s.signals,
    risk: risk(s.signals),
    candidates,
    cover: kind === 'approval' ? undefined : s.coverTop ? candidates[0]!.person : defaultCover,
    mode: s.mode ?? (kind === 'page' ? 'comment' : kind === 'approval' ? 'none' : 'assign'),
    include: kind !== 'approval',
    stateOfPlay: s.sop,
  };
}

export function seedItems(defaultCover: Person = PRIYA): WorkItem[] {
  const dc = cand(defaultCover, 2, 'Your default cover');
  const specs: Spec[] = [
    {
      key: 'SHOP-142',
      coverTop: true,
      title: 'Checkout fails for saved cards on Safari',
      sources: ['jira_assigned'],
      facts: {
        status: 'In Progress', statusCategory: 'indeterminate', priority: 'Highest', dueDate: '2026-12-16', issueType: 'Bug', projectKey: 'SHOP', labels: ['baton-demo'],
        assignee: MANU, reporter: ARJUN, updated: '2026-12-17T16:10:00Z',
        lastActivity: { by: ARJUN, at: '2026-12-17T16:10:00Z', what: 'commented' },
        lastQuestion: { by: ARJUN, at: '2026-12-17T16:10:00Z', excerpt: 'Can we ship the fix behind a flag for 4.12, or do you want it in a hotfix?' },
        blocks: [{ key: 'SHOP-150', summary: 'Release 4.12 to the App Store' }],
      },
      signals: [
        sig('waiting_on_you', 30, 'Arjun asked you something on Dec 17'),
        sig('overdue', 30, 'Overdue since Dec 16'),
        sig('high_priority', 20, 'Highest priority'),
        sig('blocking_others', 15, 'Blocks SHOP-150'),
        sig('in_progress', 10, 'In progress'),
      ],
      candidates: [cand(ARJUN, 9, 'Commented 3 times', 'Reported it'), cand(LEE, 3, 'Was assignee until Oct 4'), dc],
      sop: sop(
        'In progress. Last update yesterday by Arjun. Overdue since Dec 16.',
        'Arjun asked whether the fix ships behind a flag in 4.12 or as a hotfix.',
        'Answer Arjun about the flag, or ask Priya to decide with him.',
      ),
    },
    {
      key: 'SHOP-131',
      title: 'Q1 pricing page copy',
      sources: ['jira_assigned'],
      facts: {
        status: 'In Review', statusCategory: 'indeterminate', priority: 'Medium', dueDate: '2026-12-19', issueType: 'Story', projectKey: 'SHOP',
        assignee: MANU, reporter: LEE, updated: '2026-12-16T11:00:00Z',
        lastQuestion: { by: LEE, at: '2026-12-16T11:00:00Z', excerpt: 'Can you confirm the annual discount is 20% and not 15%?' },
      },
      signals: [
        sig('waiting_on_you', 30, 'Lee asked you something on Dec 16'),
        sig('due_soon', 15, 'Due Dec 19, before you go'),
        sig('in_progress', 10, 'In review'),
      ],
      candidates: [cand(LEE, 5, 'Reported it', 'Commented twice'), dc],
      sop: sop(
        'In review. Last update 2 days ago by Lee. Due Dec 19, before you go.',
        'Lee needs the annual discount confirmed: 20% or 15%.',
        'Confirm the discount with finance, then hand the copy to Lee.',
      ),
    },
    {
      key: 'SHOP-157',
      title: 'Refund webhook retries pile up after a timeout',
      sources: ['jira_assigned'],
      facts: {
        status: 'In Progress', statusCategory: 'indeterminate', priority: 'High', dueDate: '2027-01-02', issueType: 'Bug', projectKey: 'SHOP',
        assignee: MANU, reporter: SAM, updated: '2026-12-15T09:00:00Z',
      },
      signals: [
        sig('due_while_away', 25, 'Due Jan 2, while you are away'),
        sig('high_priority', 10, 'High priority'),
        sig('in_progress', 10, 'In progress'),
      ],
      candidates: [cand(SAM, 3, 'Reported it', 'Commented once'), dc],
      sop: sop(
        'In progress. Last update 3 days ago by you. Due Jan 2, while you are away.',
        'Nothing is blocking it.',
        'Finish the backoff change in the retry worker; Sam can review.',
      ),
    },
    {
      key: 'SHOP-163',
      title: 'Promo code field accepts expired codes',
      sources: ['jira_assigned'],
      facts: {
        status: 'To Do', statusCategory: 'new', priority: 'High', dueDate: '2026-12-30', issueType: 'Bug', projectKey: 'SHOP',
        assignee: MANU, reporter: ARJUN, updated: '2026-12-12T14:00:00Z',
      },
      signals: [sig('due_while_away', 25, 'Due Dec 30, while you are away'), sig('high_priority', 10, 'High priority')],
      candidates: [cand(ARJUN, 3, 'Reported it', 'Commented once'), dc],
      sop: sop(
        'Not started. Last update 6 days ago by Arjun. Due Dec 30, while you are away.',
        'Nothing is blocking it.',
        'Add an expiry check to the promo validator; Arjun knows the rules.',
      ),
    },
    {
      key: 'SHOP-150',
      title: 'Release 4.12 to the App Store',
      sources: ['jira_assigned'],
      facts: {
        status: 'To Do', statusCategory: 'new', priority: 'Medium', dueDate: '2026-12-29', issueType: 'Task', projectKey: 'SHOP',
        assignee: MANU, reporter: MANU, updated: '2026-12-14T10:00:00Z',
        blockedBy: [{ key: 'SHOP-142', summary: 'Checkout fails for saved cards on Safari' }],
      },
      signals: [sig('due_while_away', 25, 'Due Dec 29, while you are away')],
      candidates: [dc, cand(LEE, 1, 'Watching it')],
      sop: sop(
        'Not started. Last update 4 days ago by you. Due Dec 29, while you are away.',
        'Blocked by SHOP-142, the Safari saved-card bug.',
        'Submit the build once SHOP-142 is fixed; Priya has App Store access.',
      ),
    },
    {
      key: 'SHOP-118',
      title: 'Migrate analytics events to the new schema',
      sources: ['jira_assigned'],
      facts: {
        status: 'In Progress', statusCategory: 'indeterminate', priority: 'Medium', issueType: 'Task', projectKey: 'SHOP',
        assignee: MANU, reporter: DANA, updated: '2026-12-10T10:00:00Z',
      },
      signals: [sig('in_progress', 10, 'In progress')],
      candidates: [cand(DANA, 3, 'Reported it', 'Commented once'), dc],
      sop: sop(
        'In progress. Last update 8 days ago by you. No due date.',
        'Nothing is blocking it.',
        'Move the last four checkout events; Dana owns the schema.',
      ),
    },
    {
      key: 'SHOP-171',
      title: 'Accessibility fixes for the cart drawer',
      sources: ['jira_assigned'],
      facts: {
        status: 'To Do', statusCategory: 'new', priority: 'Medium', dueDate: '2027-01-08', issueType: 'Story', projectKey: 'SHOP',
        assignee: MANU, reporter: MEI, updated: '2026-12-09T10:00:00Z',
      },
      signals: [],
      candidates: [cand(MEI, 1, 'Reported it'), dc],
      sop: sop(
        'Not started. Last update 9 days ago by Mei. Due Jan 8, after you are back.',
        'Nothing is blocking it.',
        'Start with focus order in the drawer; Mei has the audit notes.',
      ),
    },
    {
      key: 'SHOP-97',
      title: 'Clean up legacy coupon tables',
      sources: ['jira_assigned'],
      facts: {
        status: 'To Do', statusCategory: 'new', priority: 'Low', issueType: 'Task', projectKey: 'SHOP',
        assignee: MANU, reporter: MANU, updated: '2026-11-07T10:00:00Z',
      },
      signals: [sig('stale', -10, 'Quiet for 41 days')],
      candidates: [dc],
      mode: 'watch',
      sop: sop('Not started. Quiet for 41 days. No due date.', 'Nothing is blocking it.', 'Leave it for now; no one is waiting on it.'),
    },
    {
      kind: 'page',
      pageId: '884211',
      title: 'Checkout redesign: decisions log',
      sources: ['confluence_page'],
      facts: { spaceKey: 'PROD', openComments: 3, lastEditedBy: LEE, lastEditedAt: '2026-12-16T15:00:00Z' },
      signals: [sig('page_open_comments', 10, '3 open comments on your page'), sig('page_recent_edits', 5, 'Edited by Lee on Dec 16')],
      candidates: [cand(LEE, 3, 'Edited it on Dec 16'), dc],
      sop: sop(
        'Owned by you. Lee edited it 2 days ago. 3 comments are open.',
        'Three open comments, two of them on the guest checkout decision.',
        'Resolve or answer the open comments; Lee can keep the log current.',
      ),
    },
    {
      kind: 'page',
      pageId: '884530',
      title: 'Q1 pricing experiment brief',
      sources: ['confluence_page', 'confluence_task'],
      facts: { spaceKey: 'PROD', openComments: 1, lastEditedBy: MANU, lastEditedAt: '2026-12-12T10:00:00Z', openTasks: [{ id: 't1', text: 'Share results template with finance', due: '2026-12-22' }] },
      signals: [sig('page_open_comments', 10, '1 open comment on your page')],
      candidates: [dc],
      sop: sop(
        'Owned by you. Last edited 6 days ago by you. 1 comment is open.',
        'One open task: share the results template with finance.',
        'Send finance the template; Priya can answer questions on the brief.',
      ),
    },
    {
      kind: 'approval',
      key: 'SD-21',
      title: 'Access request: production read replica for Lee',
      sources: ['jsm_approval'],
      facts: { status: 'Waiting for approval', approvalName: 'Team lead approval', reporter: LEE, updated: '2026-12-17T08:00:00Z' },
      signals: [sig('approval_pending', 25, 'Your approval is pending')],
      candidates: [],
      sop: sop(
        'Waiting for your approval since yesterday.',
        'Your decision. Approvals cannot be handed over.',
        'Approve or decline before you go.',
      ),
    },
  ];
  return specs
    .map((s) => item(s, defaultCover))
    .sort((a, b) => b.risk.score - a.risk.score || (a.facts.dueDate ?? '9').localeCompare(b.facts.dueDate ?? '9'));
}

/** Better-written lines the fake Rovo "writes" for three items. */
export const ROVO_LINES: Record<string, Pick<StateOfPlay, 'stands' | 'waitingOn' | 'next' | 'riskNote'>> = {
  'issue:SHOP-142': {
    stands: 'Fix is written and works in Safari 17; it is two days late because QA found a second card-token path.',
    waitingOn: 'A call from you: ship behind a flag in 4.12 (Arjun prefers this) or as a separate hotfix.',
    next: 'Priya decides with Arjun on Monday; flag is the safer default if nobody objects.',
    riskNote: 'Highest risk: it blocks the 4.12 release.',
  },
  'issue:SHOP-131': {
    stands: 'Copy is in review with Lee. Only the annual discount figure is still open.',
    waitingOn: 'Finance to confirm the annual discount: 20% (in the draft) or 15% (in the old deck).',
    next: 'Ask finance on Friday; once confirmed, Lee can publish without you.',
  },
  'issue:SHOP-157': {
    stands: 'Backoff change is half done in the retry worker; retries still stack after a 30 s timeout.',
    waitingOn: 'Nothing is blocking it, but it touches refunds, so it needs a careful review.',
    next: 'Finish the jittered backoff and ask Sam to review before Jan 2.',
  },
};

export function seedHandover(id: string, defaultCover: Person = PRIYA): Handover {
  return {
    id,
    owner: MANU,
    reason: 'leave',
    start: '2026-12-20',
    end: '2027-01-04',
    note: 'Reachable on phone for P1 only.',
    defaultCover,
    status: 'draft',
    createdAt: NOW,
    items: seedItems(defaultCover),
    sourceStatus: [
      { source: 'jira_assigned', ok: true, count: 8 },
      { source: 'jira_waiting', ok: true, count: 0 },
      { source: 'jira_due', ok: true, count: 0 },
      { source: 'jsm_approval', ok: true, count: 1 },
      { source: 'confluence_page', ok: true, count: 2 },
      { source: 'confluence_task', ok: false, count: 0, error: 'Confluence tasks could not be read on this site, so tasks outside your pages are not listed' },
    ],
  };
}

// ---------- A handover someone else gave to Manu (for the Covering tab) ----------
export function leeHandover(): { handover: Handover; ledger: LedgerEntry[] } {
  const mk = (key: string, title: string, s: StateOfPlay, facts: ItemFacts, signals: Signal[]): WorkItem => ({
    id: `issue:${key}`,
    kind: 'issue',
    sources: ['jira_assigned'],
    key,
    title,
    url: `${SITE}/browse/${key}`,
    facts,
    signals,
    risk: risk(signals),
    candidates: [cand(MANU, 2, 'Default cover')],
    cover: MANU,
    mode: 'assign',
    include: true,
    stateOfPlay: s,
  });
  const id = 'h-lee-1';
  const handover: Handover = {
    id,
    owner: LEE,
    reason: 'leave',
    start: '2026-12-11',
    end: '2026-12-22',
    defaultCover: MANU,
    status: 'active',
    createdAt: '2026-12-10T10:00:00Z',
    passedAt: '2026-12-10T17:20:00Z',
    page: { id: '883900', url: `${SITE}/wiki/spaces/PROD/pages/883900`, title: 'Handover: Lee Wong, Dec 11 to Dec 22' },
    sourceStatus: [],
    items: [
      mk('SHOP-128', 'Gift card balance not shown in the order summary',
        { stands: 'In review. The fix is in PR; Sam asked for one more test.', waitingOn: 'Sam’s review of the added test.', next: 'Merge once Sam approves; deploy with the Thursday train.', source: 'rovo', updatedAt: '2026-12-10T16:00:00Z' },
        { status: 'In Review', priority: 'High', dueDate: '2026-12-19' }, [sig('due_while_away', 25, 'Due Dec 19, while Lee is away'), sig('high_priority', 10, 'High priority')]),
      mk('SHOP-133', 'Shipping estimate copy for remote postcodes',
        { stands: 'Waiting on legal for the wording about delays.', waitingOn: 'Dana in legal; she promised an answer this week.', next: 'Chase Dana on Monday if nothing lands.', source: 'edited', updatedAt: '2026-12-10T16:00:00Z' },
        { status: 'Blocked', priority: 'Medium', dueDate: '2026-12-20' }, [sig('due_while_away', 25, 'Due Dec 20, while Lee is away')]),
      mk('SHOP-140', 'Weekly conversion report for the growth sync',
        { stands: 'Recurring. The query is saved in the growth dashboard.', waitingOn: 'Nothing is blocking it.', next: 'Run it Monday morning and paste it in #growth.', source: 'template', updatedAt: '2026-12-10T16:00:00Z' },
        { status: 'To Do', priority: 'Low' }, []),
    ],
  };
  const ledger: LedgerEntry[] = [
    { handoverId: id, issueKey: 'SHOP-128', type: 'commented', at: '2026-12-15T10:12:00Z', actor: SAM, excerpt: 'Test added looks good. Approving.' },
    { handoverId: id, issueKey: 'SHOP-128', type: 'status_changed', at: '2026-12-16T09:40:00Z', actor: MANU, from: 'In Review', to: 'Done' },
    { handoverId: id, issueKey: 'SHOP-133', type: 'commented', at: '2026-12-17T14:05:00Z', actor: DANA, excerpt: 'Agreed wording: "Delivery to remote postcodes can take 2 to 4 extra days." @Lee please confirm when back.', mentionsOwner: true },
    { handoverId: id, issueKey: 'SHOP-133', type: 'due_changed', at: '2026-12-17T14:07:00Z', actor: DANA, from: 'Dec 20', to: 'Dec 23' },
  ];
  return { handover, ledger };
}
