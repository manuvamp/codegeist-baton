// Shared contract for Baton. Pure types, no Forge imports.
// See docs/DESIGN.md. Change only with the orchestrator's say-so.

export type ISODate = string; // "2026-12-23" (date) or full ISO timestamp where noted

export interface Person {
  accountId: string;
  displayName: string;
  avatarUrl?: string;
}

export type Reason = 'leave' | 'role_change' | 'leaving';
export type HandoverStatus = 'draft' | 'active' | 'returned';
export type ItemKind = 'issue' | 'page' | 'approval';
export type Source = 'jira_assigned' | 'jira_waiting' | 'jira_due' | 'jsm_approval' | 'confluence_page' | 'confluence_task';

export type SignalType =
  | 'waiting_on_you'
  | 'overdue'
  | 'due_while_away'
  | 'due_soon'
  | 'approval_pending'
  | 'high_priority'
  | 'blocking_others'
  | 'in_progress'
  | 'page_open_comments'
  | 'page_recent_edits'
  | 'stale';

export interface Signal {
  type: SignalType;
  points: number;
  reason: string; // plain words, shown in the UI
  at?: ISODate;
}

export type RiskLevel = 'high' | 'medium' | 'low';

export interface Risk {
  score: number;
  level: RiskLevel;
}

export interface CoverCandidate {
  person: Person;
  score: number;
  reasons: string[];
}

export interface StateOfPlay {
  stands: string;
  waitingOn: string;
  next: string;
  riskNote?: string;
  source: 'template' | 'rovo' | 'edited';
  updatedAt: ISODate; // timestamp
}

export type IssueMode = 'assign' | 'watch' | 'none';
export type PageMode = 'comment' | 'none';

/** Facts snapshot taken at gather time. Everything the agent and the template may use. */
export interface ItemFacts {
  status?: string;
  statusCategory?: 'new' | 'indeterminate' | 'done';
  priority?: string;
  dueDate?: ISODate;
  issueType?: string;
  projectKey?: string;
  labels?: string[]; // issue labels at gather time (lets the UI spot Baton demo issues)
  assignee?: Person | null;
  reporter?: Person | null;
  updated?: ISODate; // timestamp
  lastActivity?: { by: Person; at: ISODate; what: string }; // e.g. "commented", "changed status to In Review"
  lastQuestion?: { by: Person; at: ISODate; excerpt: string }; // the comment waiting on the owner
  blocks?: { key: string; summary: string }[];
  blockedBy?: { key: string; summary: string }[];
  recentComments?: { by: Person; at: ISODate; excerpt: string }[]; // newest first, max 5, excerpt <= 300 chars
  // pages
  spaceKey?: string;
  openComments?: number;
  lastEditedBy?: Person;
  lastEditedAt?: ISODate;
  openTasks?: { id: string; text: string; due?: ISODate }[];
  // approvals
  approvalName?: string;
}

export interface WorkItem {
  id: string; // "issue:PROJ-12" | "page:12345" | "approval:PROJ-7:3"
  kind: ItemKind;
  sources: Source[];
  key?: string; // issue key
  pageId?: string;
  title: string;
  url: string;
  facts: ItemFacts;
  signals: Signal[];
  risk: Risk;
  candidates: CoverCandidate[];
  cover?: Person; // chosen cover, defaults to suggestion
  mode: IssueMode | PageMode;
  include: boolean;
  stateOfPlay: StateOfPlay;
}

export interface ItemPatch {
  id: string;
  cover?: Person | null;
  mode?: IssueMode | PageMode;
  include?: boolean;
  stateOfPlay?: Partial<Pick<StateOfPlay, 'stands' | 'waitingOn' | 'next' | 'riskNote'>>;
}

export interface SourceStatus {
  source: Source;
  ok: boolean;
  count: number;
  error?: string; // plain words, e.g. "Confluence is not reachable on this site"
}

export interface PassResult {
  itemId: string;
  action: 'comment' | 'assign' | 'watch' | 'property' | 'page' | 'page_comment' | 'unassign_back' | 'thanks_comment';
  ok: boolean; // false for a step that did not happen, whether it failed or was skipped on purpose
  skipped?: boolean; // true when the step was left out on purpose (no Confluence, no cover): not a failure, never retried
  error?: string; // for a skipped step: the plain-words reason
}

export interface Handover {
  id: string;
  owner: Person;
  reason: Reason;
  start: ISODate; // date
  end?: ISODate; // date, absent for 'leaving'
  note?: string;
  defaultCover?: Person;
  spaceId?: string;
  status: HandoverStatus;
  /** Set at gather time when the owner's own Baton demo data is loaded: only the demo items start included. */
  demoOnly?: boolean;
  createdAt: ISODate;
  passedAt?: ISODate;
  passStartedAt?: ISODate; // set while a pass runs, cleared when it ends; a second pass within 60 s is refused
  returnedAt?: ISODate;
  items: WorkItem[];
  sourceStatus: SourceStatus[];
  page?: { id: string; url: string; title: string };
  results?: PassResult[];
}

export type LedgerType =
  | 'status_changed'
  | 'commented'
  | 'assignee_changed'
  | 'resolved'
  | 'reopened'
  | 'due_changed'
  | 'priority_changed'
  | 'mentioned_owner';

export interface LedgerEntry {
  handoverId: string;
  issueKey: string;
  type: LedgerType;
  at: ISODate; // timestamp
  actor?: Person;
  from?: string;
  to?: string;
  toId?: string; // assignee changes: accountId of the new assignee (added by builder A2)
  excerpt?: string; // comment excerpt, <= 300 chars
  mentionsOwner?: boolean;
}

export interface RecapLine {
  itemId?: string; // present when about a handed-over item
  key?: string;
  title: string;
  url: string;
  text: string; // one plain sentence
  actor?: Person;
  at?: ISODate;
  quote?: string; // decision quote
}

export interface Recap {
  handoverId: string;
  owner: Person;
  period: { start: ISODate; end: ISODate }; // end = today if returned early
  headline: string; // "While you were out (Dec 23 to Jan 4): 4 closed, 2 decisions, ..."
  waitingOnYou: RecapLine[];
  cameBack: RecapLine[];
  decided: RecapLine[];
  closed: RecapLine[];
  stillWithCover: RecapLine[];
  quiet: RecapLine[];
  generatedAt: ISODate;
  cover?: Person; // the main cover (most items), else the default cover; added for the "Still with <cover>" heading
}

export interface TakeBackStep {
  itemId: string;
  key?: string;
  title: string;
  action: 'reassign_to_owner' | 'leave_alone';
  why: string; // "Still with Priya, assigned by Baton" | "Lee reassigned it to Sam on Dec 29" | "Closed" | "Watch only"
}

export interface TakeBackPlan {
  steps: TakeBackStep[];
}

export interface IssueBrief {
  handover: Pick<Handover, 'id' | 'owner' | 'start' | 'end' | 'status' | 'passedAt' | 'page'>;
  item: WorkItem;
  ledger: LedgerEntry[];
  today?: ISODate; // server date, so the panel formats dates like the rest of Baton
  /** Who is looking: the owner reads the lines as "you", a cover (or the default cover) as "<owner>", anyone else too. */
  viewer?: 'owner' | 'cover' | 'other';
}
