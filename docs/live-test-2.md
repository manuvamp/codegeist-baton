# Baton live regression test 2 (production install, one-atlas-zoyq.atlassian.net)

Run 2026-11-29, 06:00-06:25 UTC, by the live-test agent. No code was edited. Screenshots: `docs/screens/live2/`.
Method: Brave through the Playwright extension, tab in a hidden background group. **Real mouse clicks (coordinate and ref clicks) did not register inside the Baton iframe** (Load demo data was clicked 3 times that way, no resolver call reached Forge); DOM `el.click()` through a frame locator worked every time. All Baton button clicks below are DOM clicks. Clicks on the Jira page itself (View app actions, menu item) were normal Playwright clicks and worked. This is a harness limit (hidden tab), not an app problem, but it was not re-checked in a foreground tab.

## Starting state (differs from the previous log)
The last log said MP-21..MP-28 were loaded and left for filming. At the start there were **no `baton-demo` issues at all** and MP only had MP-1..MP-4. Someone or something removed the demo data since. The Hand over tab showed a fresh form (Dec 1 to Dec 16 defaults, no draft), and the yellow callout.

## Steps, timings, results

| # | Step | Result | Time |
|---|---|---|---|
| 1 | Load demo data (callout) | First attempt went into **MSD** (MSD-19..MSD-26), not MP, see problem P3. Reset step 8 loaded MP-29..MP-36. | 25.6 s (MSD), 18.8 s (MP) |
| 2 | Form: On leave, Dec 2 to Dec 14 (today Nov 29: +3 days, +12 days), default cover Ryan Lee (picker worked, form did not submit), note "Reachable on phone for P1 only." Gather | 9 items: 4 high, 3 medium, 2 low. No failed-source banner. Chips read well ("Ryan Lee (demo) asked you something on Nov 29", "Overdue since Nov 25", "Blocks MSD-23", "Due Dec 8, while you are away"). | Gather 3.8 s including form fill (button to result) |
| 3 | Write it with Rovo | Rovo opened with "Write the state of play for my handover be290cbaf84648a4.", agent read the draft, "Please review" card for Save state of play, Confirm selected, **8 of 9 cards** switched to "Written by Rovo". The Confluence page card stayed "Template" (problem P1). | click to confirm card about 20 to 30 s (not stopwatch-timed; forge log lines 06:11:39 to 06:11:52); confirm to cards updated **6.4 s** |
| 4 | Preview page, Pass the baton (space MD) | Preview correct (two mentions with counts, note, Needs attention, one table per cover). Pass dialog listed: 1 page, 8 issue comments, 5 assigned to Alana, 3 to Ryan, 1 page comment. Page "Handover: Manu Vamp, Dec 2 to Dec 14" created in Mobile Development. | Pass **6.8 s**, all steps ok (8 commented, 8 assigned, 8 watchers, 1 page commented) |
| 5 | Issue MSD-22 | Baton comment present (quoted below). Apps button > Baton handover panel shows owner, cover, Written by Rovo lines, "Since the handover: nothing has happened", Ask Baton button. Ask Baton answered (quoted below). | Ask Baton 14.8 s |
| 6 | Simulate, Welcome back, Catch me up, Take back | Simulate 5 changes, 3.3 s. I'm back recap rendered in about 1 to 2 s. Catch me up answered. Take back plan: 6 reassigned, 2 left alone (MSD-22 Closed, MSD-21 already back). Result "6 issues reassigned to you, and Ryan and Alana got a thank-you on each". Page version 2 has the green "Returned" panel: "Returned on Nov 29. Manu has taken the work back." | take back a few seconds (not stopwatch-timed) |
| 8 | Reset | Remove demo data: "Removed 9 demo items." Trashed the test handover page (REST DELETE, status now `trashed`, title is free). Loaded demo into MP (MP-29..MP-36, all assigned to Manu). Reloaded: Hand over shows the fresh form (Dec 1 to Dec 16, empty cover and note), callout present, Welcome back says "You took your work back on Nov 29. Nothing is handed over right now." | Remove 13.6 s, load 18.8 s |

## Quotes

**Written state of play, MSD-22** (Rovo; checked against the issue: comment "Can you confirm the retry limit before Friday?", Blocks MSD-23, due Dec 8):
- Where it stands: "Backlog. Ryan asked for confirmation on Nov 29. Due Dec 8, during the handover."
- Waiting on: "Ryan's question about the retry limit for billing webhooks."
- Next step: "Confirm the retry limit with Ryan before Friday."
- Risk note: "High priority and blocks the release checklist in MSD-23."
Accurate and specific; "Friday" comes from the comment, nothing invented. It is thin on "where it stands" (just the status Backlog).

**Written state of play, MSD-24** (comment: "Is there a workaround we can give the customer today?"):
- Where it stands: "Backlog. Kevin asked for a workaround on Nov 29. Highest priority."
- Waiting on: "Kevin's question about a customer workaround for large account exports."
- Next step: "Provide a workaround to Kevin, or ask Alana to investigate."
Accurate. "Ask Alana" follows from the suggested cover (Alana Grant), see P2. No invented facts in any of the 8 lines I read; MSD-23's "Blocked by the billing webhook migration in MSD-22" is correct. MSD-21: "Kevin asked for the draft ... Share the draft with Kevin, or ask Alana to prepare it" is correct ("Can you share the draft before the review?").

**Baton comment on MSD-22** (as Manu): "Handed over by Baton. Manu is away Dec 2 to Dec 14, and Ryan Lee is covering it. Where it stands: Backlog. Ryan asked for confirmation on Nov 29. Due Dec 8, during the handover. Waiting on: Ryan's question about the retry limit for billing webhooks. Next step: Confirm the retry limit with Ryan before Friday. Full handover: Handover: Manu Vamp, Dec 2 to Dec 14"

**Ask Baton about this issue (MSD-22)**, context chip "MSD-22" attached, prompt "What do I need to know about MSD-22?":
"Manu handed over MSD-22 to Ryan for the period of Dec 2 to Dec 14. State of play at handover: Stands: Backlog. Ryan asked for confirmation on Nov 29. Due Dec 8, while you are away. Waiting on: Ryan's question about the retry limit for billing webhooks. Next: Confirm the retry limit with Ryan before Friday. Risk: High priority and blocks the release checklist in MSD-23. Changes since: Nothing has changed since the handover. The issue remains in Backlog, assigned to Ryan, with a due date of Dec 8. Next step: Confirm the retry limit with Ryan. Last comment: "Can you confirm the retry limit before Friday?" — Ryan on Nov 29"
Good, grounded. (It quotes "Stands ... while you are away" in the owner's voice, see P6.)

**Welcome back recap**: "1 closed, 1 decision, 1 came back to you, 1 waiting on you. Your covers had your back; here is what happened, most important first." Waiting on you MSD-19 (Ryan asked: "Demo: (on behalf of Ryan Lee) @Manu Vamp can you confirm the date before we tell the customer?"), Came back MSD-21, Decided MSD-22 ("Agreed: we'll go with the 3-retry limit." Ryan Lee (demo)), Closed MSD-22 ("Manu closed it on Nov 29."), Quiet 5.

**Catch me up with Rovo** (first lines): "While you were out, one item was closed, one decision was made, one item came back to you, and one is waiting for your input. Waiting on you: MSD-19 Demo: Fix login timeout on the mobile app: Ryan asked on Nov 29: "can you confirm the date before we tell the customer?" Decided: MSD-22 ... Ryan confirmed on Nov 29: "Agreed: we'll go with the 3-retry limit." ... Still with the cover: MSD-24, MSD-26, MSD-20, and MSD-23 are still with Alana and have been quiet. MSD-25 is still with Ryan ... First steps: Confirm the date for the customer on MSD-19. Resume work on the Q1 roadmap review in MSD-21." Matches the UI recap.

## Problems

| ID | Severity | Where | What (exact text) |
|---|---|---|---|
| P1 | Medium | Write it with Rovo | The Confluence page item was **not saved**: the agent sent the id as `issue:page:4063234` instead of `page:4063234`, and told the user: "One item (the Confluence page) was skipped as the ID provided by the system was not recognized for saving, but you can still edit it manually in Baton." Card stays "Template"; the UI said "9 of 9" is never reached ("Rovo is writing... 0 of 9 written"; it ended with 8). The previous live run saved all 9 including `page:3670018`, so this is an agent/prompt reliability issue (the prompt builder or item-id format makes the model prefix `issue:`). Also check that the UI stops the "Rovo is writing" state when 8 of 9 arrive (it did return to normal). |
| P2 | Medium | Gather / cover suggestion | 5 of 8 items got **Alana Grant** as suggested cover with "Was assignee until Nov 29", including MSD-21 and MSD-24 where the question comes from **Kevin Campbell (demo)**. Alana is not one of the demo colleagues (earlier runs: Ryan Lee, Max Taylor, Kevin Campbell) and was never the assignee of these seeded issues (the history shows the seeded colleague). So the "reason" text is wrong or misleading, and the Confluence page ends up with "Covered by Alana Grant (5)". Probably the colleague list in MSD (assignable users) excludes Kevin/Max, so the seeder falls back to another user while the question comment still names Kevin. For filming this reads as an inconsistency ("Kevin asked", "Alana covers"). |
| P3 | Low | Demo callout | Project selection resets to the first/default project (MSD "Marketing Software Development") when switching tabs; I selected MP, switched tabs, and the next Load went into MSD. Also, the callout project default is MSD, not a normal project of the demo site; the previous notes expected MP. |
| P4 | Low | Pass the baton success | Headline "Baton passed to Alana and 1 other." although the default cover is Ryan Lee (three of the items, same as Ryan listed second). Order by item count would be fine, but a user who picked Ryan expects Ryan first. |
| P5 | Low | Pass dialog space list | Space picker lists a personal space as "Manu Vamp (~61a5022af241500072f7d67c)" (raw account id in the label). |
| P6 | Low | State of play voice | Template/Rovo text says "Due Dec 8, while you are away" ("you" = the owner); the cover reads the same text in the panel and in the Baton comment, so "you" is wrong for them. Comment and page use "during the handover" (fine); the issue panel and Ask Baton answer still show "while you are away". |
| P7 | Low | Simulate | The simulation makes "Manu closed it on Nov 29" for MSD-22 which was assigned to Ryan (the cover). Plausible as a demo but reads odd: the cover's issue is closed by the owner who is on leave. Also, one handed-back item (MSD-21, "You took it back") appears under "Came back to you" with no text of who handed it back. |
| P8 | Low | Raw demo comment text | Gather shows the waiting-on text as `Ryan Lee (demo) asked you on Nov 29: "Demo: (on behalf of Ryan Lee) @Manu Vamp Can you confirm whether we roll back the timeout change or..."` (raw "Demo: (on behalf of ...) @Manu Vamp" inside the quote), and "Last update today by Baton" in Where it stands (the demo comment is posted by the app). Welcome back quotes it too. Acceptable for a demo, a bit noisy on camera. |
| P9 | Info | Starting state | Demo data from the previous run (MP-21..MP-28) was gone at the start (see above). Cleaned and reloaded in MP-29..MP-36. |
| P10 | Info | Harness | Real mouse clicks do not reach the iframe in a hidden tab; DOM clicks do. Screenshots of a hidden tab time out (5 s) unless retried with a longer timeout. |

No broken state, no errors shown in the UI, no failed pass steps. The Confluence page looks good (screenshots 11 and 12: info panel with two mentions, note, Needs attention list, cover tables with state of play and Mode column; the State of play column is narrow so rows are tall, but readable).

## forge logs (`forge logs -e production --since 25m`)
No ERROR or WARN lines. Content, with ids removed:
- `INFO ... Baton caller: resolved from context.accountId` on every resolver call from the Baton UI (about 20 lines: load/gather/poll/pass/simulate/recap/take back, including one per 3 s poll while Rovo wrote).
- `INFO ... Baton caller: resolved from context.principal.accountId` on the Rovo action calls: 06:11:52 (Save state of play, after the confirm click), 06:15:41 (issue brief for Ask Baton), 06:17:17 (get-recap for Catch me up). Only three such lines appear; the get-handover-draft call of the agent has no line in this window (it may be logged under a different source or not at all; not checked in code).
- `INFO ... Baton sweep: nothing to do (due-back is computed on read).` at 06:03 and 06:18.
- No `Baton ledger: ...` lines, as expected: every change the app makes is dropped by `filter.ignoreSelf`, and I made no manual Jira edits during the run.
