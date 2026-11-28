# Baton live test log (demo site one-atlas-zoyq.atlassian.net, development env)

Run started 2026-11-28 by the live-test agent. Times are IST.

## Gap fixes (before the live run)
1. Resolver `takeBackPlan { id }` (owner only, fresh issue data via `planTakeBack`): `src/forge/service.ts` `takeBackPlanFor`, `src/forge/resolvers.ts`.
2. Resolver `getLedger { id }` (owner or a cover; a cover of only some items sees only those): `ledgerFor` in `service.ts`.
3. `pass { id, spaceId? }`: saves the space on the draft before passing; UI passes it directly (no separate `updateHandover`).
4. PassResult for the handover page now uses `itemId: 'page'` (was `'handover'`), same as the mock.
5. `IssueBrief.today` (types + `issueBriefFor`); the issue panel uses it.
6. `Recap.cover` = the person covering most items, else the default cover (`mainCover` in `src/core/recap.ts`); Welcome back uses it for "Still with <cover>".
7. "Simulate the time away (demo)" (`static/app/src/views/SimulateDemo.tsx`) on Covering and Welcome back, shown only for an active handover with `baton-demo` issues; needs `ItemFacts.labels` (added, filled in `issueFacts`). Mock backend has `simulateWhileAway`.

## Live run 1 (14:00-14:30 UTC)
### A. Demo data
- Load into MP (Mobile Program): ~14 s, 8 issues + page "Demo: Checkout retry design" in EO with an app footer comment.
- BUG: the "colleagues" were seeded service accounts (`config-fy26-bot`, `OneAtlassian Bitbucket`, `provision-fy26-5-bot`): they have `accountType: atlassian`. FIX: `looksLikeBot()` in `src/core/cover.ts`, applied in `jira.assignableUsers` and `jira.searchUsers`. After the fix: Ryan Lee, Max Taylor, Kevin Campbell.
- BUG: the blocks link came out reversed (MP-9 release checklist "blocks" MP-8 billing). Jira's `POST /issueLink` puts the blocker in `inwardIssue`. FIX: `jira.linkBlocks` swaps the two. After: MP-16 blocks MP-17 (correct).
- Verified in Jira (REST): 8 issues labelled baton-demo, assigned to Manu after a colleague (changelog shows Ryan/Max/Kevin), due dates Nov 24 (overdue), Nov 30, Dec 3, 4, 7, 10, none; priorities Highest/High/Medium/Low; 4 "Demo: (on behalf of ...)" question comments with a real mention of Manu.
- Remove demo data works (removed 9).

### B. Act 1 (first attempt)
- BUG: picking the default cover from the picker submitted the form (picker options were `<button>` without `type="button"` inside the form), so Gather ran with no default cover. FIX: `type="button"` on every picker/option/dismiss button in `static/app/src/ui.tsx`.
- Gather result: 9 items, 4 high (MP-13 overdue+question+Highest, MP-16 question+blocks+due while away, MP-15, MP-18), 3 medium, 2 low (page, MP-19). Cover suggestions name the previous assignee ("Was assignee until Nov 28").
- Signal text read "Baton asked you something" because the demo question comments are posted by the app. FIX: `isWaitingOnOwner` names the colleague from "Demo: (on behalf of X)" when the author is an app account, marked "(demo)" ("Ryan Lee (demo) asked you something").

### Act 2 ledger: change made before the live check
- The trigger drops `selfGenerated` events and the owner's own changes within 10 minutes after the pass ("pass echo"). The simulation's owner changes (Done, hand-back) usually happen right after a pass in a demo, so they would be dropped; the app's comments are self-generated. FIX: `simulateWhileAway` also appends a ledger entry for each change it makes (comment author/time from the API response, so it dedupes with the REST history); `getLedger` and `issueBrief` now run `dedupeEntries` so an event copy does not show twice.

## Live run 2
(continues below)
Deployed with all fixes above (14:35 UTC). Demo data reloaded into MP: MP-13..MP-20 + page 3670018 in EO (21 s).

### B. Act 1 (run 2)
- Form: On leave, Dec 1 to Dec 13, default cover Ryan Lee (picker no longer submits), note "Reachable on phone for P1 only." Gather: **2.4 s**, 9 items (4 high, 3 medium, 2 low). No failed-source banner (all sources ok). Page item gets the default cover ("Your default cover"). Screenshot `screens/live/01-handover-gathered.png`.
- **Write it with Rovo**: Rovo chat opens in the side panel with agent "Baton" and the prompt `Write the state of play for my handover <id>.`. The agent read the draft (get-handover-draft: it used the exact item ids, incl. `page:3670018`) and then showed a **"Please review" confirm card for `Save state of play` (UPDATE verb)** with the full JSON and "Confirm selected / Cancel". After Confirm, the action **invoked reliably**; all 9 cards switched to "Written by Rovo" within ~6 s (UI polling) and the agent replied with the top 3 risks. **Rovo verb finding: UPDATE works on this site, with one confirm click; no switch to GET needed.** Screenshots `02-rovo-writing-confirm-card.png`, `03-written-by-rovo.png`. Total Rovo time ~40 s from click to card.
- Preview page: correct (three cover mentions with counts, note, "Needs attention this week", one table per cover with the Rovo lines). `04-preview-page.png`.
- Pass confirm lists the exact actions (1 page in the chosen space, 8 comments, 3/3/2 assignments, 1 page comment) and the space picker; picked Mobile Development (MD) to exercise `pass {spaceId}`. `05-pass-confirm.png`.
- **Pass: 6.1 s**, every step ok (8 commented, 8 assigned, 8 watchers, 1 page commented). `06-success.png`.
- Verified in Jira/Confluence: page 3801090 "Handover: Manu Vamp, Dec 1 to Dec 13" in MD (`07-confluence-handover-page.png`); MP-13/MP-16 assigned to Ryan, MP-20 to Max; Manu added as watcher; ADF comment "Handed over by Baton. Manu is away Dec 1 to Dec 13, and Ryan Lee is covering it." + three lines; issue property `baton.handover` with handoverId, coverId, pageId; footer comment on the demo page.
- Copy nits seen: confirm dialog says "Ryan and Kevin and Max"; success view says "Ryan was mentioned once ... has the state of play on every item" even with three covers.

### C. Act 2
- Issue view MP-16 (first visit asked the Jira onboarding question; answered "Software development"). Apps button > "Baton handover" opens the panel: "Handed over by Manu to Ryan on Nov 28, back Dec 13. Handover page", the Rovo lines, "Since the handover: Nothing has happened". `08-issue-panel-and-comment.png`. The panel was cut off at the "Ask Baton" button: FIX `viewportSize: large` in `manifest.yml`.
- "Ask Baton about this issue" opens Rovo (Baton agent, issue context attached) with "What do I need to know about MP-16?"; the agent answered from get-issue-brief (handover, three lines, risk note, "nothing changed", current status, last comment). `09-ask-baton-issue-brief.png`.
- Demo copy said "Remove it from Baton > Settings" (no such place): FIX "Baton > Demo data" (`service.ts`).
- Covering tab (as owner): empty state, as expected; the Simulate block shows there (owner has an active demo handover).
- **Simulate the time away: 4.4 s**, 5 of 5 steps ok, message "They are in Baton's ledger and the Welcome back recap now."
- No `forge logs` output at all for the trigger (the handler only logged errors). Added one log line per event (`Baton ledger: <event> <key> self=<bool> entries=<n>`) to see what arrives.

### D. Act 3 (first look, before the recap fixes)
- "I'm back": recap in **2.5 s**. Correct sections: waiting on you MP-13 (the simulated question), came back MP-15, decided MP-16 (quote), closed MP-16.
- BUGS: (1) period "Dec 1 to Nov 28" (returned before the leave started); (2) "Still with Ryan" listed the pass itself ("Manu reassigned it to Kevin on Nov 28", for 5 items), because the issue history after `passedAt` contains the pass's own assignments; (3) "Baton asked you" / "Baton, Nov 28" for demo comments; (4) heading "Still with Ryan" although Ryan, Kevin and Max cover.
- FIXES: `buildRecap` period starts at the pass day when you return before the leave starts; new `isPassEcho` drops the owner's assignment-to-cover and "Handed over by Baton" comment within 15 min of the pass (other owner changes stay); `demoActor` in `src/core/ledger.ts` names the demo colleague "(demo)" in ledger/REST comment entries and the simulation's own entries; Welcome back says "Still with your covers" / "Your covers had your back" when there are several covers. Copy: "Ryan, Kevin and Max" (`joinNames`), success view no longer says only the first cover was mentioned.
- "Catch me up with Rovo" (before the recap fixes): Rovo opened with "Catch me up on my handover <id>." and the agent answered from get-recap (headline, waiting on you, decided with the quote, came back, closed, still with covers per person, first steps). It already named "Ryan" because it read the "on behalf of" text.

### E. MCP tools (admin)
- Path: **admin.atlassian.com > (organisation one-atlas-zoyq) > Apps > Sites > one-atlas-zoyq > Connected apps > Installed apps > Baton (DEV) > View app details > section TOOLS "Expose tools to MCP-compatible apps" > Enable tools > Enable**. Direct URL: `https://admin.atlassian.com/s/d3c0be95-f5d0-41e3-a2f8-2c37bcda3a24/user-connected-apps/4Z7qxX5lAkQ3BeFWH81mHRF2DF5aOkAk/details?product=jira`.
- Done 14:50 UTC: now "Enabled". The details page also shows "Connected to: Jira (required), Confluence", Environment Development, version 2.3.0, and a note that some details are hidden until sharing is enabled in the developer console ("Distribute your apps").

### Trigger check (Act 2 ledger from Jira events)
- 14:59 UTC: Manu commented on MP-17 directly in Jira (a real user change, not through the app). ~15 min later the MP-17 issue panel rendered **blank**: a ledger entry had arrived from the trigger (so real users' events do reach the ledger; MP-17 had no directly recorded entry), and the UI crashed on it: `TypeError: Cannot read properties of undefined (reading 'split')`. Cause: the `avi:jira:commented:issue` payload's `comment.author` carries only `accountId`, so the entry's actor had no `displayName`. FIX: `eventToEntries` names the comment author from the handover's known people (`resolvePerson`), `userToPerson` never returns an undefined name, and the UI's `firstName` tolerates a missing name. Tests added.
- Machine RAM was below the ram-guard limit for long stretches (0.3-0.9 GB free), so deploys queued for many minutes.

### D. Act 3 (after the fixes, deploy 15:20 UTC)
- Second "Simulate the time away": 4.0 s, 5/5 ok.
- "I'm back": recap in **1.4 s**: "While you were out · Nov 28 to Nov 28" (same-day range now prints once: `formatRange` fix after this run), "2 closed, 2 decisions, 1 came back to you, 1 waiting on you. Your covers had your back". Waiting on you MP-15 ("Kevin asked you ... It is assigned to you again"), came back MP-18, decided MP-16 + MP-13 with quotes, closed MP-16 + MP-13, still with your covers MP-17 ("Manu commented ..., and Max has it now" = my live check comment), quiet MP-20/MP-14/MP-19. No pass echo any more. One leftover "Baton, Nov 28" author on the decision recorded before `demoActor` existed (old stored entry; new runs name "Ryan Lee (demo)"). `10-welcome-back-recap.png`.
- "Take my work back": plan from the new `takeBackPlan` resolver (fresh data): reassign MP-20/MP-14/MP-17 (Max) and MP-19 (Ryan); leave MP-13/MP-16 (Closed) and MP-15/MP-18 ("Already back with you"). `11-take-back-plan.png`. Take back done; `12-take-back-result.png`. Verified: MP-20 and MP-19 assigned to Manu with "Back from leave and taking this back. Thanks, Max/Ryan, for covering."; closed items untouched; handover page version 2 with "Returned on Nov 28. Manu has taken the work back."
- Copy bug: the modal and result said "leave Ryan a thank-you" / "Ryan was thanked" although Max got three of them. FIX: `coverNames()` in WelcomeBack names the covers of the items actually taken back.

### Trigger finding (from `forge logs`, deploy with the per-event log line)
- 15:21 simulation (app comments as `asApp`; Done and hand-back as `asUser`) and 15:25 take back (`asUser` reassignments and comments): **no trigger invocation at all**.
- 15:26:54 Manu commented on MP-17 directly in Jira: `INFO 15:26:55.777Z Baton ledger: avi:jira:commented:issue MP-17 self=false entries=0` (about 2 s later; 0 entries because the handover was already returned). The 14:59 user comment earlier did reach the ledger (shown in the MP-17 panel).
- Conclusion: with `filter.ignoreSelf: true` the platform drops **every** change the app makes, both `asApp` and `asUser` on the user's behalf, before invoking the trigger. Changes people make in Jira (the cover, teammates, the owner by hand) arrive within seconds. So the simulation must record its own changes directly (done: `simulateWhileAway` appends ledger entries; readers dedupe). This also means the "pass echo" filter in the trigger never sees the pass itself (harmless), and the recap's REST history is the only place the pass shows up (handled by `isPassEcho`). DESIGN's "within about 3 minutes" is really ~2 s for real users.

## Reset for filming (15:35 UTC)
- Removed the demo data (9 items, 15 s), deleted the test handover page 3801090 (to trash, so a new pass gets the plain title; if Confluence still counts the trashed title, `pass` retries with the time added), loaded the demo again: MP-21..MP-28 + page "Demo: Checkout retry design" in EO, colleagues Ryan Lee / Max Taylor / Kevin Campbell, MP-24 blocks MP-25, 4 question comments. No draft; no active handover. Hand over tab shows the form. Welcome back shows "You took your work back on Nov 28" until the next pass (the returned test handover stays in history).
- MCP tools stay enabled.

## Timings
| Step | Time |
|---|---|
| Load demo data | 14-21 s |
| Gather | 2.4 s |
| Rovo writes 9 items (click to cards updated, incl. one confirm click) | ~40 s |
| Pass the baton (page + 8 issues x 4 steps + 1 page comment) | 6.1 s |
| Simulate the time away | 4.0-4.4 s |
| Recap ("I'm back") | 1.4-2.5 s |
| Remove demo data | 15 s |

## Not verified / still open
- Covering tab as a cover: only the owner account is available, so the cover's UI was not seen live. The cover side is covered by unit tests (`getLedger` for a cover, `listCovering`), and by the owner's issue panel, which renders the same ledger component.
- The Rovo "Catch me up" and "Ask Baton" answers were checked once each; after the recap fixes "Catch me up" was not re-run (get-recap returns the same `Recap` the UI shows).
- Not re-checked after the final deploy (15:30): the take-back copy fix (`coverNames`), the "Ryan, Kevin and Max" join, the same-day period and the panel `viewportSize: large` (all UI/manifest only, typechecked, tests green).
- External MCP client connection: not attempted (orchestrator).
- Admin details page says some details are hidden until sharing is enabled in the developer console ("Distribute your apps"); needed before judges install from another site.
