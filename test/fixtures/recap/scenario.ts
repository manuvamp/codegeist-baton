// Hand-built scenario: Manu hands 7 issues, 1 page and 1 approval to Priya and Lee for Dec 23 to Jan 4.
import type { AdfNode, JiraComment, JiraHistory, JiraIssue, JiraUser } from '../../../src/core/raw';
import type { Handover, LedgerEntry, Person, PassResult, RiskLevel, Signal, WorkItem } from '../../../src/core/types';

export const SITE = 'https://acme.atlassian.net';
export const manu: Person = { accountId: 'u-manu', displayName: 'Manu Parasuraman' };
export const priya: Person = { accountId: 'u-priya', displayName: 'Priya Sharma' };
export const lee: Person = { accountId: 'u-lee', displayName: 'Lee Chen' };
export const arjun: Person = { accountId: 'u-arjun', displayName: 'Arjun Rao' };
export const sam: Person = { accountId: 'u-sam', displayName: 'Sam Ortiz' };

export const ju = (p: Person): JiraUser => ({ accountId: p.accountId, displayName: p.displayName, accountType: 'atlassian', active: true });

export const PASSED_AT = '2026-12-22T16:00:00.000Z';

const level = (score: number): RiskLevel => (score >= 50 ? 'high' : score >= 25 ? 'medium' : 'low');

export function item(o: {
  key?: string;
  pageId?: string;
  kind?: WorkItem['kind'];
  title: string;
  cover?: Person;
  mode?: WorkItem['mode'];
  include?: boolean;
  signals?: Signal[];
  due?: string;
  assignee?: Person | null;
  lines?: [string, string, string];
  approvalName?: string;
  riskNote?: string;
}): WorkItem {
  const kind = o.kind ?? 'issue';
  const signals = o.signals ?? [];
  const score = Math.max(0, signals.reduce((s, x) => s + x.points, 0));
  const id = kind === 'page' ? `page:${o.pageId}` : kind === 'approval' ? `approval:${o.key}:1` : `issue:${o.key}`;
  const [stands, waitingOn, next] = o.lines ?? ['In progress.', 'Nothing is blocking it.', 'Keep going.'];
  return {
    id,
    kind,
    sources: [kind === 'page' ? 'confluence_page' : kind === 'approval' ? 'jsm_approval' : 'jira_assigned'],
    key: o.key,
    pageId: o.pageId,
    title: o.title,
    url: kind === 'page' ? `${SITE}/wiki/spaces/PAY/pages/${o.pageId}` : `${SITE}/browse/${o.key}`,
    facts: { assignee: o.assignee === undefined ? manu : o.assignee, dueDate: o.due, approvalName: o.approvalName },
    signals,
    risk: { score, level: level(score) },
    candidates: o.cover ? [{ person: o.cover, score: 3, reasons: ['Your default cover'] }] : [],
    cover: o.cover,
    mode: o.mode ?? (kind === 'page' ? 'comment' : kind === 'approval' ? 'none' : 'assign'),
    include: o.include ?? true,
    stateOfPlay: { stands, waitingOn, next, riskNote: o.riskNote, source: 'template', updatedAt: '2026-12-20T10:00:00.000Z' },
  };
}

const sig = (type: Signal['type'], points: number, reason: string): Signal => ({ type, points, reason });

export function scenarioHandover(): Handover {
  const items: WorkItem[] = [
    item({
      key: 'PAY-12',
      title: 'Payment retries fail for EU cards',
      cover: priya,
      due: '2026-12-27',
      signals: [sig('waiting_on_you', 30, 'Arjun asked you something on Dec 18'), sig('due_while_away', 25, 'Due Dec 27, while you are away'), sig('in_progress', 10, 'In progress')],
      lines: [
        'In progress. Last update 2 days ago by Arjun. Due Dec 27, while you are away.',
        "Arjun's question about retry limits for 3-D Secure cards.",
        'Answer Arjun on the retry limit, or ask Lee, who wrote the original retry code.',
      ],
      riskNote: 'Customers in the EU see failed payments until this ships.',
    }),
    item({
      key: 'PAY-15',
      title: 'Update API rate limits for partners',
      cover: priya,
      due: '2026-12-29',
      signals: [sig('due_while_away', 25, 'Due Dec 29, while you are away'), sig('high_priority', 10, 'High priority')],
      lines: ['To do. Agreed in principle with partners on Dec 10.', 'Final numbers from Lee.', 'Get the numbers from Lee, then update the gateway config.'],
    }),
    item({
      key: 'PAY-18',
      title: 'Refund report export to CSV',
      cover: priya,
      signals: [sig('in_progress', 10, 'In progress')],
      lines: ['In progress. Half the columns are done.', 'Nothing is blocking it.', 'Finish the remaining columns with Sam.'],
    }),
    item({
      key: 'PAY-21',
      title: 'Fraud rule review for Q1',
      cover: lee,
      due: '2026-12-24',
      signals: [sig('due_soon', 15, 'Due Dec 24, before you go'), sig('high_priority', 20, 'Highest priority')],
      lines: ['In review. Draft rules are in the linked page.', 'Sign-off from the risk team.', 'Ask the risk team for sign-off by Dec 24.'],
    }),
    item({
      key: 'PAY-24',
      title: 'Clean up stale feature flags',
      cover: priya,
      signals: [sig('stale', -10, 'Quiet for 41 days')],
      lines: ['To do. Quiet for 41 days.', 'Nothing is blocking it.', 'Leave it until January unless a flag breaks.'],
    }),
    item({
      key: 'PAY-27',
      title: 'Checkout latency dashboard',
      cover: priya,
      mode: 'watch',
      signals: [sig('in_progress', 10, 'In progress'), sig('blocking_others', 15, 'Blocks PAY-31')],
      lines: ['In progress with Arjun.', 'The SRE team agreeing on a p95 target.', 'Watch for the SRE sign-off, then close PAY-31.'],
      assignee: arjun,
    }),
    item({
      key: 'PAY-30',
      title: 'Webhook signature docs <draft> & "examples"',
      cover: lee,
      mode: 'none',
      lines: ['To do.', 'Nothing is blocking it.', 'Pick it up in January.'],
    }),
    item({
      key: 'PAY-33',
      title: 'Old spike, not handed over',
      include: false,
    }),
    item({
      kind: 'page',
      pageId: '98765',
      title: 'Payments on-call runbook',
      cover: priya,
      signals: [sig('page_open_comments', 10, '3 open comments on your page')],
      lines: ['Up to date except the escalation table.', '3 open comments from the SRE team.', 'Answer the comments, then update the escalation table.'],
    }),
    item({
      kind: 'approval',
      key: 'PAY-7',
      title: 'Access request: production database',
      approvalName: 'Change approval',
      signals: [sig('approval_pending', 25, 'Your approval is pending')],
    }),
  ];
  const results: PassResult[] = items
    .filter((i) => i.kind === 'issue' && i.include && i.mode === 'assign')
    .map((i) => ({ itemId: i.id, action: 'assign' as const, ok: true }));
  return {
    id: 'h1',
    owner: manu,
    reason: 'leave',
    start: '2026-12-23',
    end: '2027-01-04',
    note: 'Reachable on phone for P1 only.\nPriya decides on refunds & <anything> urgent.',
    defaultCover: priya,
    spaceId: '111',
    status: 'active',
    createdAt: '2026-12-20T09:00:00.000Z',
    passedAt: PASSED_AT,
    items,
    sourceStatus: [],
    page: { id: '555', url: `${SITE}/wiki/spaces/PAY/pages/555`, title: 'Handover: Manu Parasuraman, Dec 23 to Jan 4, 2027' },
    results,
  };
}

// ---- ADF / issue builders ----
export const adf = (...content: AdfNode[]): AdfNode => ({ type: 'doc', content: [{ type: 'paragraph', content }] });
export const txt = (text: string): AdfNode => ({ type: 'text', text });
export const men = (p: Person): AdfNode => ({ type: 'mention', attrs: { id: p.accountId, text: '@' + p.displayName.split(' ')[0] } });

let cid = 0;
export const comment = (by: Person, created: string, body: AdfNode | string): JiraComment => ({ id: String(++cid), author: ju(by), created, body });

let hid = 0;
export const history = (by: Person, created: string, items: JiraHistory['items']): JiraHistory => ({ id: String(++hid), author: ju(by), created, items });

export function issue(
  key: string,
  summary: string,
  o: { status?: string; cat?: string; assignee?: Person | null; reporter?: Person; comments?: JiraComment[]; histories?: JiraHistory[]; resolutiondate?: string; created?: string } = {},
): JiraIssue {
  return {
    id: key.replace(/\D/g, ''),
    key,
    fields: {
      summary,
      status: { name: o.status ?? 'In Progress', statusCategory: { key: o.cat ?? 'indeterminate' } },
      assignee: o.assignee === undefined ? null : o.assignee && ju(o.assignee),
      reporter: o.reporter ? ju(o.reporter) : null,
      comment: { comments: o.comments ?? [] },
      resolutiondate: o.resolutiondate ?? null,
      created: o.created,
    },
    changelog: { histories: o.histories ?? [] },
  };
}

const statusItem = (from: string, to: string) => ({ field: 'status', fromString: from, toString: to });
const assignItem = (from: Person | null, to: Person | null) => ({
  field: 'assignee',
  from: from?.accountId ?? null,
  fromString: from?.displayName ?? null,
  to: to?.accountId ?? null,
  toString: to?.displayName ?? null,
});

/** Current state of every handed-over issue on Jan 4, as REST would return it. */
export function scenarioCurrent(): JiraIssue[] {
  return [
    issue('PAY-12', 'Payment retries fail for EU cards', {
      status: 'Done',
      cat: 'done',
      assignee: priya,
      resolutiondate: '2026-12-30T11:00:00.000Z',
      comments: [
        comment(arjun, '2026-12-18T09:00:00.000Z', adf(men(manu), txt(' what retry limit do we use for 3-D Secure?'))),
        comment(priya, '2026-12-29T15:00:00.000Z', adf(txt("Talked to Arjun. Agreed with him: we'll go with three retries and an idempotency key. Shipping tomorrow."))),
      ],
      histories: [
        history(priya, '2026-12-30T11:00:00.000Z', [statusItem('In Progress', 'Done'), { field: 'resolution', to: '10000', toString: 'Done' }]),
      ],
    }),
    issue('PAY-15', 'Update API rate limits for partners', {
      status: 'To Do',
      cat: 'new',
      assignee: priya,
      comments: [comment(lee, '2027-01-02T10:30:00.000Z', adf(men(manu), txt(' can you confirm the new API limits before we tell partners?')))],
    }),
    issue('PAY-18', 'Refund report export to CSV', {
      assignee: sam,
      histories: [history(lee, '2026-12-29T09:15:00.000Z', [assignItem(priya, sam)])],
    }),
    issue('PAY-21', 'Fraud rule review for Q1', {
      status: 'In Review',
      assignee: manu,
      histories: [history(lee, '2027-01-03T17:40:00.000Z', [assignItem(lee, manu)])],
    }),
    issue('PAY-24', 'Clean up stale feature flags', { status: 'To Do', cat: 'new', assignee: priya }),
    issue('PAY-27', 'Checkout latency dashboard', {
      status: 'In Review',
      assignee: arjun,
      comments: [comment(arjun, '2026-12-28T12:00:00.000Z', adf(txt('The SRE team signed off on a p95 target of 800 ms. Dashboard is ready for review.')))],
      histories: [history(arjun, '2026-12-28T11:58:00.000Z', [statusItem('In Progress', 'In Review')])],
    }),
    issue('PAY-30', 'Webhook signature docs <draft> & "examples"', { status: 'To Do', cat: 'new', assignee: manu }),
  ];
}

/** Ledger written by the trigger. Overlaps with REST history (dedupe), plus one event REST lost. */
export function scenarioLedger(): LedgerEntry[] {
  return [
    { handoverId: 'h1', issueKey: 'PAY-12', type: 'resolved', at: '2026-12-30T11:00:30.000Z', actor: priya, from: 'In Progress', to: 'Done' },
    { handoverId: 'h1', issueKey: 'PAY-27', type: 'status_changed', at: '2026-12-28T11:58:10.000Z', actor: { accountId: 'u-arjun', displayName: '' }, from: 'In Progress', to: 'In Review' },
    { handoverId: 'h1', issueKey: 'PAY-18', type: 'priority_changed', at: '2026-12-27T08:00:00.000Z', actor: sam, from: 'Medium', to: 'High' },
  ];
}

export const newlyAssigned = (): JiraIssue[] => [
  issue('PAY-40', 'Chargeback dispute for order 1182', {
    status: 'To Do',
    cat: 'new',
    assignee: manu,
    histories: [history(sam, '2027-01-02T08:00:00.000Z', [assignItem(null, manu)])],
  }),
];

export const mentionedUnanswered = (): JiraIssue[] => [
  issue('OPS-3', 'Q1 capacity plan', {
    status: 'In Progress',
    assignee: arjun,
    comments: [comment(arjun, '2026-12-31T10:00:00.000Z', adf(men(manu), txt(' are we OK to drop the old region in Q1?')))],
  }),
];

export const approvals = (): JiraIssue[] => [
  issue('PAY-7', 'Access request: production database', { status: 'Waiting for approval', cat: 'new', reporter: arjun, created: '2026-12-19T09:00:00.000Z' }),
];
