# Baton: design (source of truth for every builder)

Written 2026-11-28 by the orchestrator. Change it only with the orchestrator's say-so.
Platform facts and sources: `docs/research/forge-platform.md`. Competitors: `docs/research/competitors.md`.

## The product in one line
Out-of-office apps reassign your tickets. Baton hands over your work, keeps a ledger while you are away, and catches you up when you are back.

Differentiators against other Codegeist entries (Standby, Relay, HandoffIQ, Porchlight): a written state of play per item (Rovo, with a template fallback), a ledger of what happened to handed-over work (act 2), and a "While you were out" recap with one-click take-back (act 3). Nobody else does acts 2 and 3.

## Ground rules
- Gathering, risk ranking, cover suggestion, ledger and recap are deterministic TypeScript in `src/core/` (pure functions, no Forge imports) with unit tests. Forge I/O lives in `src/forge/`.
- No `@forge/llm` (billed to us). Rovo does the writing; every Rovo step has a deterministic template fallback, so the app is complete without Rovo.
- Writes to Jira and Confluence happen only from Baton's own UI after the user confirms (resolver functions using `api.asUser()`). Rovo agent actions are reads, plus one action that saves Baton's own drafts.
- Never claim what the app does not do (no Bitbucket, no Slack/email, no calendar sync, no JSM approval delegation).

## Architecture
One Forge app, Jira-first.
- `jira:globalPage` "Baton" (Custom UI, React + Vite, Atlassian tokens) with three tabs: Hand over, Covering, Welcome back. Plus a small Settings/Demo area.
- `jira:issuePanel` "Baton handover" (Custom UI, same bundle, different entry route) shown on handed-over issues.
- `rovo:agent` "Baton" with actions (below) and a `rovo:skill` (`skills/baton-handover/SKILL.md`).
- `rovo:mcp` exposing the GET actions as MCP tools. `app.rovo` metadata defined now.
- `trigger` on `avi:jira:updated:issue`, `avi:jira:commented:issue`, `avi:jira:assigned:issue` with `ignoreSelf: true` writes the ledger.
- `scheduledTrigger` (hour): marks handovers whose return date passed as "due back" so the Welcome back tab lights up; nothing else.
- Confluence is reached over REST (`requestConfluence`) for page gathering and the handover page. Whether this needs a Confluence installation is a day-1 check.
- Storage: `@forge/kvs` behind a `Store` interface (`src/core/store.ts`) so tests use an in-memory store, and so we can switch to Jira entity properties if `rovo:mcp` tool calls cannot see KVS data written from Jira modules (known community report). Each issue handed over also gets the issue property `baton.handover` (small JSON) so any context can find the handover from the issue.

## Act 1: Before you go
1. The user enters: reason (`leave` | `role_change` | `leaving`), away from date, back date (none for `leaving`), default cover person, optional note ("Reachable on phone for P1 only").
2. "Gather my work" calls resolver `gather`. Sources (each wrapped so one failing source never fails the whole gather; failures are returned in `sourceStatus`):
   - J1 assigned: JQL `assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC` (max 100).
   - J2 waiting on you: JQL `(watcher = currentUser() OR reporter = currentUser()) AND assignee != currentUser() AND statusCategory != Done AND updated >= -30d` (max 50); kept only if `isWaitingOnOwner` is true.
   - J3 due while away: covered by J1 plus `duedate` checks; also JQL `reporter = currentUser() AND statusCategory != Done AND duedate >= "<start>" AND duedate <= "<end>"`.
   - S1 approvals: JQL `approval = myPending()` (JSM; error means no JSM, fine).
   - C1 pages: CQL `type = page AND (creator = currentUser() OR contributor = currentUser()) AND lastmodified >= now("-30d")`, then per page open footer comments and open inline comments (v2) and last editor; kept if owned by the user and (open comments > 0 or edited by someone else in 14 days).
   - C2 Confluence tasks assigned to the user, incomplete (v2 `/wiki/api/v2/tasks?assigned-to=<me>&status=incomplete`), attached to their page item or as their own items.
   - Search requests use `fields=summary,status,priority,duedate,assignee,reporter,issuelinks,comment,updated,created,project,issuetype,labels` and `expand=changelog` to avoid per-issue calls.
3. `buildItems` (pure) turns raw data into `WorkItem`s: signals, risk, cover candidates, template state of play. Sorted by risk score desc, then due date asc.
4. "Write it with Rovo": the UI saves the draft handover, then `rovo.open({type:'forge', agentKey:'baton-agent', agentName:'Baton', prompt})` with the prompt `Write the state of play for my handover <id>.` The agent calls `get-handover-draft`, writes three lines per item, ranks risk in words, then calls `save-state-of-play` with JSON. The UI polls `getHandover` every 3 s while waiting and marks items whose `stateOfPlay.source` became `rovo`. If `rovo.isEnabled()` is false, the button is replaced by a note: templates are used.
5. The user edits per item: three lines, cover person, mode (`assign` | `watch` | `none`; pages: `comment` | `none`), include toggle. Approvals cannot be handed over by API: they show under "Decide before you go" with a link.
6. "Pass the baton" opens a confirm dialog that lists exactly what will happen (counts per action), then resolver `pass` runs as the user:
   - Creates the Confluence handover page (storage format) in the chosen space (default: first space the user can create pages in; the user can pick). Without Confluence, or with no space the user can create pages in, the pass still runs: the confirm dialog says "Skipped: Confluence is not available" and the page step is recorded as `{ itemId: 'page', action: 'page', ok: false, skipped: true, error: 'Skipped: Confluence is not available, …' }`. A skipped step (no Confluence, or an item with no cover) is not a failure: it is left out of "N steps to retry" and of Retry failed, and the success view says what was skipped and why. With no cover an item's mode is `none`: Baton comments and records, nothing is reassigned.
   - For each included issue: adds a comment (ADF) with the three lines, the cover name (plain text, no mention, to avoid one notification per issue), and the page link; assigns to cover (mode `assign`) and adds the owner as watcher, or adds the cover as watcher (mode `watch`); sets issue property `baton.handover`.
   - For included pages with mode `comment`: adds a footer comment naming the cover and the dates.
   - The page @mentions the cover once at the top: "<Cover>, you are covering N things for <Owner> until <date>. K need you this week." That mention is the one briefing notification. (Jira's own assignment notifications still fire; say so, do not hide it.)
   - Records `PassResult` per item (ok or error text) and stores the results after each item, so an interrupted pass keeps its progress and a retry skips completed steps. Partial failure is shown honestly with a retry for failed items. While a pass runs the handover carries `passStartedAt`; a second pass (double click, retry) within 60 s of it is refused. It is cleared when the pass ends.
   - Handover status becomes `active`; index keys are written (`issue:<key>`, `cover:<accountId>`).

## Act 2: While you are out
- Trigger handler: look up `issue:<key>`; if not part of an active handover, return. Else append a `LedgerEntry` (status change, comment with excerpt and whether it mentions the owner, assignee change, due date change, priority change, resolution). Pure mapping lives in `src/core/ledger.ts` (`eventToEntries`). A restricted comment (`visibility` set, or a JSM internal note with `jsdPublic: false`) gives a `commented` entry with no excerpt and no mention check; the same holds in `historyToEntries` and for `recentComments`/`lastQuestion` at gather time, because covers read these.
- Covering tab (for the cover person): one block per handover they cover: "You are covering 6 things for Manu until Jan 4. Two need you this week." Each item: the state of play, then "Since the handover" ledger lines, plus "Ask Baton" which opens Rovo with `What do I need to know about <KEY>?`.
- Issue panel: on a handed-over issue, shows who handed it to whom and when, the three lines, and the ledger for this issue. Button "Ask Baton about this issue".
- Agent action `get-issue-brief` returns the state of play, ledger, and the last 5 comments for one issue.

## Who sees what (`scopeFor(h, accountId)` in `src/forge/service.ts`)
- The owner sees the whole handover, in every status.
- Nobody else sees a `draft`.
- The default cover sees every included item.
- An item cover sees only the included items whose `cover` is them; someone who covers no item sees nothing.
- Used by `getHandover`, `getContext` (covering), `getLedger` (entries only for the visible items), `changes-since`, and `issueBrief`: there the owner, the default cover and that item's cover skip the Jira check; anyone else (other covers included) gets the brief only if the issue read as them succeeds.
- The caller comes only from the invocation context (`context.accountId`, else `context.principal.accountId`), never from a payload; the source name (not the id) is logged.

## Act 3: When you are back
- Welcome back tab appears when the user has an active handover (always reachable via "I'm back early"; judges must not wait for dates).
- Resolver `recap` computes a `Recap` (pure `buildRecap` in `src/core/recap.ts`) from: the handover, the ledger, and fresh REST reads (current state and changelog/comments since `passedAt` for every item; JQL `assignee = currentUser() AND assignee CHANGED AFTER "<start>"` for new arrivals; JQL for issues updated since start where the owner is mentioned in a comment and has not replied; `approval = myPending()`). REST is the source of truth; the ledger fills in actor names and anything REST lost; entries are de-duplicated by (issueKey, type, at within 2 minutes).
- Sections, in this order: "Waiting on you" (newly waiting, needs action), "Came back to you", "Decided" (comments with decision language, quoted with author and date), "Closed", "Still with <cover>", "Quiet". A header line: "While you were out (Dec 23 to Jan 4): 4 closed, 2 decisions, 1 came back to you, 3 waiting on you."
- "Catch me up with Rovo" opens Rovo with `Catch me up on my handover <id>.`; the agent calls `get-recap`.
- "Take my work back": confirm dialog lists the plan (`TakeBackPlan`): items still assigned to the cover by Baton go back to the owner, with a short thanks comment; items someone reassigned elsewhere are left alone and shown as such; watch-mode items are left as they are. Then handover status `returned`, and the Confluence page gets a "Returned on <date>" status line appended.

## Risk score (pure, explainable; every point has a reason string)
| Signal | Points | Reason text example |
|---|---|---|
| `waiting_on_you` | 30 | "Arjun asked you something on Dec 18" |
| `overdue` | 30 | "Overdue since Dec 15" |
| `due_while_away` | 25 | "Due Dec 27, while you are away" |
| `due_soon` (within 7 days of start, before start) | 15 | "Due Dec 22, before you go" |
| `approval_pending` | 25 | "Your approval is pending" |
| `high_priority` | 20 for Highest/Blocker/Critical, 10 for High | "Highest priority" |
| `blocking_others` (unresolved outward `blocks` links) | 15 | "Blocks PROJ-9" |
| `in_progress` (statusCategory indeterminate) | 10 | "In progress" |
| `page_open_comments` | 10 | "3 open comments on your page" |
| `page_recent_edits` (by others, 14 days) | 5 | "Edited by Lee on Dec 19" |
| `stale` (not updated for 30+ days) | -10 | "Quiet for 41 days" |
Level: score >= 50 high, >= 25 medium, else low. Score floor 0.

`isWaitingOnOwner(issue, ownerId)`: the latest comment is by someone else, is newer than the owner's latest comment on the issue, and either mentions the owner (ADF mention node with the owner's accountId, or `[~accountid:<id>]` in text) or, when the owner is assignee or reporter, ends a sentence with `?`.

## Cover suggestion (pure)
Candidates per issue from: previous assignees in the changelog (+3, "Was assignee until Oct 4"), comment authors (+2 per comment, cap +6, "Commented 3 times"), reporter (+1, "Reported it"), the default cover (+2, "Your default cover"). Exclude the owner, app/bot accounts (`accountType != 'atlassian'`) and inactive users. Ranked by score, top 3 kept. `suggestedCover` = top candidate, else the default cover. Pages: last editors other than the owner, then the default cover.

## Template state of play (pure, `src/core/template.ts`)
Three short lines, each under 140 characters, written in plain words, no jargon:
- stands: status + last activity + due date. "In progress. Last update 3 days ago by Arjun. Due Dec 27, while you are away."
- waitingOn: the most important blocker: question to you, blocking issue, your approval, open page comments, or "Nothing is blocking it."
- next: one concrete step with a person to ask. "Answer Arjun's question about the API change, or ask Priya to."
Source `template`. Rovo output replaces it with source `rovo`; a user edit sets `edited`.

## Decision language (recap "Decided")
Comment text (lowercase) containing any of: "decided", "we'll go with", "we will go with", "agreed", "going with", "signed off", "approved", "let's go with", "final call", "won't do", "will not do", "ship it". Quote the sentence that contains it (max 200 chars).

## Rovo agent and actions
Agent `baton-agent`, name "Baton". Prompt in `prompts/agent.md`: plain, specific; writes three lines per item; never invents facts not in the action output; names people; British/US neutral plain English; no emojis.
Actions (all `GET` unless stated), every one also listed in `rovo:mcp` except `save-state-of-play`:
| Key | Inputs | Returns |
|---|---|---|
| `get-handover-draft` | `handoverId` (string, optional: latest draft of the caller) | items with facts and current lines |
| `save-state-of-play` (`UPDATE`) | `handoverId` (string), `items` (string: JSON array of `{id, stands, waitingOn, next, riskNote?}`) | count saved |
| `get-handover` | none | the caller's active or draft handover summary, and handovers they cover |
| `whats-waiting-on-me` | none | live list of items waiting on the caller (gather J1/J2/S1 subset, waiting_on_you or approval_pending only) |
| `changes-since` | `since` (string ISO date, optional, default handover start) | ledger + recap lines for the caller's handover, or for handovers they cover |
| `get-issue-brief` | `issueKey` (string) | handover info, state of play, ledger, last 5 comments |
| `get-recap` | `handoverId` (string, optional) | the Recap |
Day-1 check, verified live 2026-11-28: the `UPDATE` action shows a "Please review" confirm card with the JSON and invokes reliably after "Confirm selected". It stays `UPDATE`.
Action handlers identify the caller from the invocation context (`context.principal.accountId` or equivalent), never from an input.

## Resolver API (Custom UI -> backend), all via `invoke(name, payload)`
| Name | Payload | Returns |
|---|---|---|
| `takeBackPlan` | `{ id }` (owner) | `TakeBackPlan` from fresh issue data |
| `getLedger` | `{ id }` (owner; a cover sees only the items `scopeFor` gives them) | `LedgerEntry[]` (de-duplicated) |
| `getContext` | none | `{ me: Person, siteUrl, rovoAgentKey, today, draft?: Handover, active?: Handover, covering: Handover[], returned?: Handover }` |
| `searchUsers` | `{ query }` | `Person[]` (max 10, atlassian accounts only) |
| `listSpaces` | none | `{ id, key, name }[]` spaces the user can create pages in (max 25) |
| `gather` | `{ reason, start, end?, defaultCover?: Person, note? }` | `Handover` (status `draft`, saved) |
| `getHandover` | `{ id }` | `Handover`, scoped to the caller (see "Who sees what") |
| `updateItems` | `{ id, items: ItemPatch[] }` | `Handover` |
| `updateHandover` | `{ id, patch: { defaultCover?, start?, end?, note?, spaceId? } }` | `Handover` |
| `previewPage` | `{ id }` | `{ title, storageHtml }` |
| `pass` | `{ id, spaceId? }` | `Handover` (status `active`, `results` filled) |
| `retryFailed` | `{ id }` | `Handover` |
| `recap` | `{ id }` | `Recap` |
| `takeBack` | `{ id, itemIds?: string[] }` | `{ handover: Handover, results: PassResult[] }` |
| `issueBrief` | `{ issueKey }` | `IssueBrief \| null` |
| `loadDemoData` | `{ projectKey, spaceId? }` | `{ created: string[], colleagues: string[], steps: DemoStep[] }` |
| `removeDemoData` | none (only the person who loaded it) | `{ removed: number, remaining: string[], steps: DemoStep[], message?: string }` (never throws for a partial failure; `remaining` lists what is left) |
| `simulateWhileAway` | `{ id }` (an active handover of the caller; demo issues only) | `{ steps: DemoStep[], ok: number, failed: number, message: string }` |
| `listProjects` | none | `{ key, name }[]` projects where the user can create issues |
| `discardDraft` | `{ id }` | `{ ok: true }` |
Errors: resolvers throw `Error` with a user-readable message; the UI shows it in a banner.

## Demo data (one click, honest)
The real demo site has about 10 seeded people and the owner has no issues and no pages, so demo data brings its own colleagues. `loadDemoData` picks 2-3 active `atlassian` accounts other than the caller from `GET /rest/api/3/user/assignable/search?project=<KEY>` (no apps, no inactive accounts) and, in the project the user picks, creates 8 issues labelled `baton-demo` as the user. Each is first assigned to a colleague, then reassigned to the user, so the changelog shows a real previous assignee (which drives cover suggestions). Priority varies; due dates are relative to today: overdue, due before a leave starting in 3 days, due during a 12-day leave, none. One `blocks` link joins two demo issues. Question comments are posted by the app (`asApp`), start with "Demo: (on behalf of <colleague>)" and carry a real ADF mention of the user, so `isWaitingOnOwner` fires. A Confluence page "Demo: Checkout retry design", created by the user in a space they can create in (the one they pick, else the first), gets one open footer comment from the app, also marked "Demo:". Nothing pretends to be a real colleague. If there are no colleagues, issues are simply assigned to the user. Every step is attempted on its own and reported in `steps` (`{ step, ok, key?, error? }`), so a half-loaded demo is visible.
`loadDemoData` stores `createdBy` (the caller's accountId) in `settings:demo`, checks `spaceId` like every other space id (`^\d{1,20}$`), and refuses to load over a set someone else loaded. `removeDemoData` is for the person who loaded the set only ("Only the person who loaded the demo data can remove it"). It deletes only the stored keys that still carry the `baton-demo` label (no label search), and the page; the app-account delete fallback runs only for such issues whose reporter is the caller. A set stored before `createdBy` existed: only issues the caller reported are deleted. Whatever could not be deleted stays in `settings:demo`.
`simulateWhileAway` (owner only, active handover only, demo issues only, and only issues the caller's fresh Jira read returns) lets a judge see acts 2 and 3 without waiting: the app posts a decision comment ("Agreed: we'll go with the 3-retry limit.") and a question that mentions the owner, plus a progress note, as "Demo:" comments; one demo issue moves to Done and one is reassigned from the cover back to the owner, both as the owner. The recap reads Jira directly, so it shows these at once. Verified live 2026-11-28: `ignoreSelf` drops every change the app makes, `asApp` and `asUser` alike, so the trigger never sees them; `simulateWhileAway` therefore appends a ledger entry for each change it makes itself, and `getLedger`/`issueBrief` de-duplicate against any event copy. Changes people make in Jira reach the trigger in about 2 seconds.

## Storage keys (KVS)
- `handover:<id>`: `Handover` (items included; keep under 200 items; values over 200 KB are split into `handover:<id>:items:<n>` by the store layer).
- `owner:<accountId>`: `{ draftId?, activeId?, history: string[] }`
- `cover:<accountId>`: `string[]` handover ids (active only)
- `issue:<KEY>`: `{ handoverId }`
- `ledger:<handoverId>:<at epoch ms, 13 digits>:<random>`: one `LedgerEntry` per key, written once and never read back to modify, so two Jira events for the same handover arriving together cannot overwrite each other. `readLedger` lists by prefix (`Store.list`, KVS query `beginsWith`, 100 per page with cursor) and sorts by `at`.
- `settings:demo`: `{ issueKeys: string[], pageId?: string, projectKey?: string, colleagues?: Person[], createdBy?: string }`
- Read-modify-write is kept for `owner:`, `cover:` and `issue:` keys because they are written only from one user's own actions (pass, take back, draft edits), never from concurrent Jira events.

## UI design direction
Atlassian Design System tokens (`@atlaskit/tokens`) and a few `@atlaskit` components; light and dark both work. Calm, document-like, generous whitespace. A baton-orange accent (`#F5A524`-ish, as a token override) used sparingly for the "Pass the baton" action and the risk "high" chip. Every item card reads in one glance: risk chip, key and title, signal chips with reasons, three lines, cover picker with the reason, mode switch. The recap reads like a letter: "Welcome back, Manu." then the sections. Empty states teach (e.g. "Nothing waiting on you. Load demo data to try Baton.").

## Out of scope (do not build, do not claim)
Bitbucket PRs, Slack or email, calendar or HR sync, automatic reassignment without a human click, JSM approval delegation, Teamwork Graph (unless verified on day 1), `@forge/llm`.
