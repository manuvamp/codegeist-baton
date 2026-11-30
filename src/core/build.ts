// Turns raw Jira and Confluence data into ranked WorkItems. Pure. See docs/DESIGN.md "Act 1".
import { excerpt } from './adf';
import { isRestrictedComment } from './ledger';
import { suggestIssueCovers, suggestPageCovers } from './cover';
import { DEMO_LABEL, mentionTexts, ownerNameVariants, viewComment } from './demo';
import type { JiraChangeItem, JiraComment, JiraHistory, JiraIssue, RawPage } from './raw';
import {
  blockLinks,
  commentText,
  fmtDate,
  isWaitingOnOwner,
  issueSignals,
  issueUsers,
  pageEditedByOthers,
  pageSignals,
  scoreRisk,
  sortedComments,
  toMs,
  toPerson,
} from './signals';
import type { GatherContext } from './signals';
import type { ISODate, IssueMode, ItemFacts, Person, Source, WorkItem } from './types';
import { templateStateOfPlay } from './template';

export interface GatherInput {
  assigned: JiraIssue[];
  waiting: JiraIssue[];
  due: JiraIssue[];
  approvals: JiraIssue[];
  pages: RawPage[];
}

// ---------------------------------------------------------------- facts

/** The changed value of a changelog item. (`toString` is also an Object method, so check the type.) */
const changedTo = (item: JiraChangeItem): string | undefined => (typeof item.toString === 'string' && item.toString ? item.toString : undefined);

const FIELD_ORDER = ['status', 'assignee', 'priority', 'duedate', 'resolution'];

function describeHistory(h: JiraHistory, today?: ISODate): string {
  const rank = (i: JiraChangeItem): number => {
    const n = FIELD_ORDER.indexOf(i.field.toLowerCase());
    return n === -1 ? FIELD_ORDER.length : n;
  };
  const item = [...h.items].sort((a, b) => rank(a) - rank(b))[0];
  if (!item) return 'updated it';
  const to = changedTo(item);
  switch (item.field.toLowerCase()) {
    case 'status':
      return to ? `changed status to ${to}` : 'changed the status';
    case 'assignee':
      return to ? `assigned it to ${to}` : 'unassigned it';
    case 'priority':
      return to ? `changed priority to ${to}` : 'changed the priority';
    case 'duedate':
      return to ? `changed the due date to ${fmtDate(to, today)}` : 'removed the due date';
    case 'resolution':
      return to ? `resolved it as ${to}` : 'reopened it';
    default:
      return `updated ${item.field}`;
  }
}

export function issueFacts(issue: JiraIssue, ownerId: string, today?: ISODate): ItemFacts {
  const f = issue.fields;
  const users = issueUsers(issue);
  const comments = sortedComments(issue);
  const cat = f.status?.statusCategory?.key;
  const facts: ItemFacts = {};

  if (f.status?.name) facts.status = f.status.name;
  if (cat === 'new' || cat === 'indeterminate' || cat === 'done') facts.statusCategory = cat;
  if (f.priority?.name) facts.priority = f.priority.name;
  if (f.duedate) facts.dueDate = f.duedate.slice(0, 10);
  if (f.issuetype?.name) facts.issueType = f.issuetype.name;
  if (f.project?.key) facts.projectKey = f.project.key;
  else facts.projectKey = issue.key.split('-')[0];
  facts.assignee = toPerson(f.assignee) ?? null;
  facts.reporter = toPerson(f.reporter) ?? null;
  if (f.updated) facts.updated = f.updated;
  if (f.labels?.length) facts.labels = f.labels.slice(0, 20);

  // Last activity: the newest of the latest comment and the latest changelog entry (a comment wins a tie).
  const latestComment = comments[comments.length - 1];
  const latestHistory = [...(issue.changelog?.histories ?? [])].sort((a, b) => toMs(b.created) - toMs(a.created))[0];
  const ownerNames = ownerNameVariants(users.get(ownerId));
  // A Baton demo comment is posted by the app for a colleague: show that colleague, marked (demo), not "Baton".
  const asReader = (c: JiraComment): { by: Person; text: string } | undefined => {
    const by = toPerson(c.author);
    if (!by) return undefined;
    const text = commentText(c.body, users);
    const view = viewComment(c.author, text, [...ownerNames, ...mentionTexts(c.body, ownerId)]);
    return { by: view.demo ? { ...by, displayName: view.name } : by, text: view.text };
  };
  const commentActivity = latestComment && asReader(latestComment)?.by;
  const someone: Person = { accountId: 'unknown', displayName: 'Someone' };
  if (latestComment && commentActivity && (!latestHistory || toMs(latestComment.created) >= toMs(latestHistory.created))) {
    facts.lastActivity = { by: commentActivity, at: latestComment.created, what: 'commented' };
  } else if (latestHistory) {
    facts.lastActivity = { by: toPerson(latestHistory.author) ?? someone, at: latestHistory.created, what: describeHistory(latestHistory, today) };
  }

  // Restricted comments (role/group visibility, JSM internal notes) are never quoted: covers read these facts.
  const q = isWaitingOnOwner(issue, ownerId);
  const latest = comments[comments.length - 1];
  if (q.waiting && q.question && !isRestrictedComment(latest)) facts.lastQuestion = q.question;

  const { blocks, blockedBy } = blockLinks(issue);
  if (blocks.length > 0) facts.blocks = blocks;
  if (blockedBy.length > 0) facts.blockedBy = blockedBy;

  const recent = comments.filter((c) => !isRestrictedComment(c)).reverse().slice(0, 5);
  const mapped = recent.flatMap((c) => {
    const r = asReader(c);
    return r ? [{ by: r.by, at: c.created, excerpt: excerpt(r.text, 300) }] : [];
  });
  if (mapped.length > 0) facts.recentComments = mapped;

  return facts;
}

function pageFacts(page: RawPage, ctx: GatherContext): ItemFacts {
  const facts: ItemFacts = {};
  if (page.spaceKey) facts.spaceKey = page.spaceKey;
  facts.openComments = (page.openFooterComments ?? 0) + (page.openInlineComments ?? 0);
  if (page.lastEditedBy) facts.lastEditedBy = page.lastEditedBy;
  if (page.lastEditedAt) facts.lastEditedAt = page.lastEditedAt;
  const mine = (page.tasks ?? []).filter((t) => !t.assigneeId || t.assigneeId === ctx.owner.accountId);
  if (mine.length > 0) {
    facts.openTasks = mine.map((t) => (t.due ? { id: t.id, text: t.text, due: t.due } : { id: t.id, text: t.text }));
  }
  const comments = [...(page.comments ?? [])]
    .sort((a, b) => toMs(b.at) - toMs(a.at))
    .slice(0, 5)
    .map((c) => ({ by: c.by, at: c.at, excerpt: excerpt(c.excerpt, 300) }));
  if (comments.length > 0) facts.recentComments = comments;
  return facts;
}

// ---------------------------------------------------------------- pages

/** A page is worth handing over when the owner owns or created it and it has open comments or fresh edits by others. */
export function keepPage(page: RawPage, ctx: GatherContext): boolean {
  const id = ctx.owner.accountId;
  if (page.ownerId !== id && page.authorId !== id) return false;
  return page.openFooterComments + page.openInlineComments > 0 || pageEditedByOthers(page, ctx) !== undefined;
}

// ---------------------------------------------------------------- build

function sourceList(...s: (Source | undefined)[]): Source[] {
  return [...new Set(s.filter((x): x is Source => !!x))];
}

export function buildItems(input: GatherInput, ctx: GatherContext): WorkItem[] {
  const ownerId = ctx.owner.accountId;
  const defaultCover = ctx.defaultCover && ctx.defaultCover.accountId !== ownerId ? ctx.defaultCover : undefined;

  // Merge the four Jira lists by issue key, remembering where each issue came from.
  const merged = new Map<string, { issue: JiraIssue; sources: Source[] }>();
  const add = (issues: JiraIssue[], source: Source, accept: (i: JiraIssue) => boolean): void => {
    for (const issue of issues) {
      if (!accept(issue)) continue;
      const entry = merged.get(issue.key);
      if (!entry) {
        merged.set(issue.key, { issue, sources: [source] });
        continue;
      }
      if (!entry.sources.includes(source)) entry.sources.push(source);
      if (!entry.issue.changelog && issue.changelog) entry.issue = issue;
    }
  };
  const open = (i: JiraIssue): boolean => i.fields.status?.statusCategory?.key !== 'done';
  add(input.assigned, 'jira_assigned', open);
  add(input.waiting, 'jira_waiting', (i) => open(i) && isWaitingOnOwner(i, ownerId).waiting);
  add(input.due, 'jira_due', open);
  add(input.approvals, 'jsm_approval', open);

  const assignedKeys = new Set(input.assigned.map((i) => i.key));
  const approvalKeys = new Set(input.approvals.map((i) => i.key));

  // With the owner's demo data loaded, only the demo issues and the demo page start included.
  const demoIssue = (i: JiraIssue): boolean => (i.fields.labels ?? []).includes(DEMO_LABEL);
  const demoPage = (p: RawPage): boolean => !!ctx.demo?.pageId && p.id === ctx.demo.pageId;
  const demoOnly =
    !!ctx.demo &&
    ([...merged.values()].some((m) => demoIssue(m.issue)) || input.pages.some((p) => demoPage(p) && keepPage(p, ctx)));

  const items: WorkItem[] = [];

  for (const [key, { issue, sources }] of merged) {
    const include = !demoOnly || demoIssue(issue);
    const inApprovals = approvalKeys.has(key);
    const isApprovalItem = inApprovals && !assignedKeys.has(key);
    const signals = issueSignals(issue, ctx, { approvalPending: inApprovals });
    const risk = scoreRisk(signals);
    const facts = issueFacts(issue, ownerId, ctx.today);
    if (isApprovalItem) {
      // Approvals cannot be handed over by API: no cover, no action, shown under "Approvals <owner> decides before leaving".
      const base = {
        id: `approval:${key}`,
        kind: 'approval' as const,
        sources,
        key,
        title: issue.fields.summary,
        url: `${ctx.siteUrl}/browse/${key}`,
        facts,
        signals,
        risk,
        candidates: [],
        mode: 'none' as const,
        include,
      };
      items.push({ ...base, stateOfPlay: templateStateOfPlay(base, ctx) });
      continue;
    }
    const candidates = suggestIssueCovers(issue, ctx);
    const cover = candidates[0]?.person ?? defaultCover;
    // Assigning only makes sense for the owner's own tickets. Someone else's ticket stays with them:
    // the cover just watches it (and nothing at all if the cover already is the assignee).
    const ownTicket = issue.fields.assignee?.accountId === ownerId;
    const mode: IssueMode = !cover
      ? 'none'
      : ownTicket
        ? 'assign'
        : issue.fields.assignee?.accountId === cover.accountId
          ? 'none'
          : 'watch';
    const base = {
      id: `issue:${key}`,
      kind: 'issue' as const,
      sources,
      key,
      title: issue.fields.summary,
      url: `${ctx.siteUrl}/browse/${key}`,
      facts,
      signals,
      risk,
      candidates,
      ...(cover ? { cover } : {}),
      mode,
      include,
    };
    items.push({ ...base, stateOfPlay: templateStateOfPlay(base, ctx) });
  }

  for (const page of input.pages) {
    if (!keepPage(page, ctx)) continue;
    const facts = pageFacts(page, ctx);
    const signals = pageSignals(page, ctx);
    const candidates = suggestPageCovers(page, ctx);
    const cover = candidates[0]?.person ?? defaultCover;
    const base = {
      id: `page:${page.id}`,
      kind: 'page' as const,
      sources: sourceList('confluence_page', facts.openTasks ? 'confluence_task' : undefined),
      pageId: page.id,
      title: page.title,
      url: page.url,
      facts,
      signals,
      risk: scoreRisk(signals),
      candidates,
      ...(cover ? { cover } : {}),
      mode: 'comment' as const,
      include: !demoOnly || demoPage(page),
    };
    items.push({ ...base, stateOfPlay: templateStateOfPlay(base, ctx) });
  }

  return items.sort(compareItems);
}

function compareItems(a: WorkItem, b: WorkItem): number {
  if (b.risk.score !== a.risk.score) return b.risk.score - a.risk.score;
  const da = a.facts.dueDate;
  const db = b.facts.dueDate;
  if (da !== db) {
    if (!da) return 1;
    if (!db) return -1;
    if (da !== db) return da < db ? -1 : 1;
  }
  return (a.key ?? a.id).localeCompare(b.key ?? b.id, 'en', { numeric: true });
}
