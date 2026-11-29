# Module contract (who owns which file, and the exact exports)

Types: `src/core/types.ts`, REST shapes: `src/core/raw.ts`, ADF helpers: `src/core/adf.ts`. These three are fixed; ask the orchestrator before changing them (if you must add an optional field, add it and say so in your report).
All of `src/core/*` is pure TypeScript: no `@forge/*` imports, no network, no `Date.now()` inside logic (take `today`/`now` from arguments). Dates: `today` is `YYYY-MM-DD`; timestamps are ISO strings. Format dates for people in English as `Dec 23` (UTC, `en-US`, month short, day numeric); add the year only when the date is more than 180 days away from `today` (either direction): `Dec 30` on Jan 5 2027, `Jun 29, 2027` on Dec 30 2026. All date helpers live in `src/core/dates.ts` (`formatDate`, `formatRange`, `fmtDate` (alias of `formatDate`), `toMs`, `dateOnly`, `daysBetween`); `signals.ts` and `render.ts` re-export them.

## Builder A1: gathering (`src/core/signals.ts`, `cover.ts`, `template.ts`, `build.ts`, tests in `test/`)
```ts
export interface GatherContext { owner: Person; start: ISODate; end?: ISODate; today: ISODate; now: ISODate; siteUrl: string; defaultCover?: Person }
// signals.ts
export function toPerson(u: JiraUser | null | undefined): Person | undefined
export function isWaitingOnOwner(issue: JiraIssue, ownerId: string): { waiting: boolean; question?: { by: Person; at: ISODate; excerpt: string } }
export function issueSignals(issue: JiraIssue, ctx: GatherContext, opts?: { approvalPending?: boolean }): Signal[]
export function pageSignals(page: RawPage, ctx: GatherContext): Signal[]
export function scoreRisk(signals: Signal[]): Risk
// cover.ts
export function suggestIssueCovers(issue: JiraIssue, ctx: GatherContext): CoverCandidate[]
export function suggestPageCovers(page: RawPage, ctx: GatherContext): CoverCandidate[]
// template.ts
export function templateStateOfPlay(item: Omit<WorkItem, 'stateOfPlay'>, ctx: GatherContext): StateOfPlay
// build.ts
export interface GatherInput { assigned: JiraIssue[]; waiting: JiraIssue[]; due: JiraIssue[]; approvals: JiraIssue[]; pages: RawPage[] }
export function issueFacts(issue: JiraIssue, ownerId: string): ItemFacts
export function buildItems(input: GatherInput, ctx: GatherContext): WorkItem[]
```
`GatherContext` is exported from `signals.ts`.

## Builder A2: ledger, recap, rendering, storage (`src/core/decision.ts`, `ledger.ts`, `recap.ts`, `takeback.ts`, `render.ts`, `store.ts`, `repo.ts`, tests in `test/`)
```ts
// decision.ts
export function findDecision(text: string): string | null
// ledger.ts
export function eventToEntries(event: JiraEvent, handover: Handover): LedgerEntry[]
export function historyToEntries(issue: JiraIssue, handover: Handover): LedgerEntry[] // changelog + comments after passedAt
export function dedupeEntries(entries: LedgerEntry[]): LedgerEntry[]          // same issueKey+type within 2 minutes, keep the richer one; sorted by at asc
// recap.ts
export interface RecapInput { handover: Handover; ledger: LedgerEntry[]; current: JiraIssue[]; newlyAssigned: JiraIssue[]; mentionedUnanswered: JiraIssue[]; approvals: JiraIssue[]; today: ISODate; now: ISODate; siteUrl: string }
export function buildRecap(input: RecapInput): Recap
// takeback.ts
export function planTakeBack(handover: Handover, current: JiraIssue[]): TakeBackPlan
// render.ts
export { formatDate, formatRange } from './dates' // formatDate(d, today?) -> "Dec 23" | "Jun 29, 2027" (> 180 days from today); formatRange(start, end, today?) -> "Dec 23 to Jan 4" | "from Dec 23"
export function coverReason(s: Signal, item: WorkItem, h: Handover, today: ISODate): string // a signal reason in the cover's voice ("Arjun asked Manu something on Dec 18"); built from type + facts, falls back to s.reason
export function coverStateOfPlay(item: WorkItem, h: Handover, today: ISODate): { stands: string; waitingOn: string; next: string } // template lines reworded for the cover; used by the page and both comments
export function handoverPageTitle(h: Handover): string  // "Handover: Manu Parasuraman, Dec 23 to Jan 4"
export function briefingLine(h: Handover, today: ISODate, coverId?: string): string // "You are covering 6 things for Manu until Jan 4. 2 need you this week."
export function renderHandoverPage(h: Handover, opts: { today: ISODate; siteUrl: string }): { title: string; storageHtml: string }
export function issueHandoverComment(item: WorkItem, h: Handover, pageUrl?: string): AdfDoc
export function pageHandoverComment(item: WorkItem, h: Handover, pageUrl?: string): string // Confluence storage HTML
export function thanksComment(h: Handover, item: WorkItem): AdfDoc
export function returnedStatusHtml(h: Handover, today: ISODate): string
// store.ts
export interface Store { get<T>(key: string): Promise<T | undefined>; set<T>(key: string, value: T): Promise<void>; delete(key: string): Promise<void>; list<T>(prefix: string): Promise<{ key: string; value: T }[]> } // list: every key starting with prefix, all pages, key order
export class MemoryStore implements Store {}
// repo.ts
export interface OwnerIndex { draftId?: string; activeId?: string; history: string[] }
export interface DemoState { issueKeys: string[]; pageId?: string; projectKey?: string; colleagues?: Person[]; createdBy?: string }
export class Repo {
  constructor(store: Store, idGen?: () => string)
  newId(): string
  saveHandover(h: Handover): Promise<void>           // splits items into chunks of 40 under handover:<id>:items:<n>
  getHandover(id: string): Promise<Handover | undefined>
  deleteHandover(id: string): Promise<void>
  getOwnerIndex(accountId: string): Promise<OwnerIndex>
  setOwnerIndex(accountId: string, idx: OwnerIndex): Promise<void>
  addCovering(accountId: string, handoverId: string): Promise<void>
  removeCovering(accountId: string, handoverId: string): Promise<void>
  listCovering(accountId: string): Promise<Handover[]>
  indexIssue(issueKey: string, handoverId: string): Promise<void>
  unindexIssue(issueKey: string): Promise<void>
  unindexIssueIf(issueKey: string, handoverId: string): Promise<void> // only while issue:<key> still points at handoverId (take back uses this)
  handoverForIssue(issueKey: string): Promise<Handover | undefined>
  appendLedger(handoverId: string, entries: LedgerEntry[]): Promise<void> // one KVS key per entry: ledger:<id>:<at ms, 13 digits>:<random>; safe for concurrent appends
  readLedger(handoverId: string): Promise<LedgerEntry[]>   // lists by prefix, sorted by at
  getDemo(): Promise<DemoState | undefined>
  setDemo(d: DemoState | undefined): Promise<void>
}
```

## Builder B: Custom UI (`static/app/**` only)
React + Vite + TypeScript app, built to `static/app/dist`. Talks to the backend only through `@forge/bridge` `invoke` and `rovo`, wrapped in `static/app/src/api.ts` so that `npm run dev` uses a mock backend (`static/app/src/mock/*`) with realistic data. May import types from `../../src/core/types` (type-only imports).

## Builder C: Forge layer (`manifest.yml`, `src/index.ts`, `src/forge/**`, `prompts/**`, `skills/**`, `test/forge/**`)
Resolvers, Rovo actions, triggers, KVS store adapter (`src/forge/kvsStore.ts` implementing `Store`, `list` via `kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(100)` with `nextCursor`), REST clients, demo data. Demo resolvers (`src/forge/service.ts`): `loadDemoData({ projectKey, spaceId? })` -> `{ created, colleagues, steps }`; `removeDemoData()` -> `{ removed, remaining, steps, message? }`; `simulateWhileAway({ id })` -> `{ steps, ok, failed, message }` where `DemoStep = { step: string; ok: boolean; key?: string; error?: string }` (owner only, active handover, demo issues only; see DESIGN "Demo data"). Calls only the exports above from `src/core`.

## Added during the live test (2026-11-28)
- `cover.ts`: `looksLikeBot(displayName): boolean` (seeded service accounts with accountType `atlassian`; used by `jira.assignableUsers` and `jira.searchUsers`).
- `recap.ts`: `mainCover(h): Person | undefined` (fills `Recap.cover`), `isPassEcho(entry, h, passedMs): boolean` (drops the owner's own pass from the recap).
- `ledger.ts`: `demoActor(actor, text)` (names the colleague of a "Demo: (on behalf of X)" comment as "X (demo)").
- Types: `Recap.cover?`, `IssueBrief.today?`, `ItemFacts.labels?`.
- `service.ts`: `takeBackPlanFor(h)`, `ledgerFor(deps, h, caller)`.

## Added in the review fixes (2026-11-29)
- `service.ts`: `scopeFor(h, accountId): Handover | undefined` (who sees what; DESIGN "Who sees what"), `CONFLUENCE_SKIPPED`; `callerFrom(context)` takes no payload; `removeDemoData(deps, caller)`; `Caller.cloudId?` keys the site URL cache.
- `ledger.ts`: `isRestrictedComment(c)` (comment `visibility` set or `jsdPublic === false`: never quoted or scanned).
- Types: `Handover.passStartedAt?`; raw: `JiraComment.visibility?`, `JiraComment.jsdPublic?` (and the same on `JiraEvent.comment`); repo: `DemoState.createdBy?`, `Repo.unindexIssueIf`.
