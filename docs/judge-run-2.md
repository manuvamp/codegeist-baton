# Judge run 2: Baton on a clean Jira-only site

Site: baton-judge-test.atlassian.net (free Jira, no Confluence, no Rovo, one human user). Project: Judge Test (KAN). Followed `docs/JUDGE-INSTRUCTIONS.md` literally, 2026-11-29. App was already installed (section 1 not redone). MCP (section 6) skipped, no Rovo.

Timing: from opening Baton to the finished Welcome back recap, about 12.5 minutes of wall clock. About 6 of those were lost to my browser tool, not the app: the first clicks on buttons inside the Baton iframe were not delivered (see tool note), and screenshots of the page stalled while a modal was open. A person with a normal mouse would be at roughly 6 to 7 minutes, in line with the "about 70 seconds of app waiting plus reading and clicking" claim. Total from first click to the take-back result plus cleanup: about 14 minutes.

Tool note (not an app bug, but unconfirmed): in a hidden automation tab, plain Playwright clicks on buttons inside the Baton iframe (Load demo data, Gather my work, Preview page) did nothing; a DOM click event worked every time. The Atlassian-owned buttons and the Jira sidebar clicked fine. I treat this as an automation artifact, but a real-mouse check of "Load demo data" is worth doing once.

## Step table

| Instruction step | What I did | What I saw | Result | Time |
|---|---|---|---|---|
| 1. Install | Checked Apps > Your apps | Baton listed under Your apps (already installed, not reinstalled) | OK | 0:20 |
| 2.1 Open Baton | Apps expanded by one click, Baton link | Page loads, Baton iframe appears within about 3 s. No consent screen | OK | 0:10 |
| 2.2 Consent screen | none appeared | Matches "may or may not appear" | OK | 0 |
| 2.3 Yellow box, pick project, Load demo data | Chose Judge Test (KAN) in the list, clicked Load demo data | The Project list defaults to "(Example) Billing System Dev (SAM1)", not the project you probably want. Button spinner then message | OK (with note) | 0:25 |
| 2.4 Wait 14-21 s | Waited | Loading took roughly 25-35 s here (my estimate, I could not time it exactly because of the tool issue). Message: "Demo data loaded: KAN-4..KAN-11. Now fill in the form below and press Gather my work." 8 issues (KAN-4..11), matches. | PROBLEM (minor): slower than stated, see P6 | 3:00 incl. tool trouble |
| 3.2 Why handing over: "Leave is selected" | Looked | The option is labelled "On leave" | PROBLEM (trivial) P7 | 0 |
| 3.3 Dates | The form was pre-filled Dec 1 / Dec 16. I set Away 2026-12-02 (3 days) and Back 2026-12-14 (15 days) | Date fields accept typing; shown dd-mm-yyyy in the browser, yyyy-mm-dd in the accessibility tree | OK | 0:20 |
| 3.4 Default cover | Typed "a", "e", "man" in the cover field | "No one matches ..." every time. The site has only one human user (me). The list also shows "No one matches" with an empty box. Continued without cover. | OK per rules, PROBLEM P4 (empty search text) | 0:40 |
| 3.5 Note | Typed "Reachable on phone for P1 only." | Fine | OK | 0:10 |
| 3.6 Gather my work | Clicked | Result in under 3 s. Headline "13 things. Four need attention before you go." 4 High, 8 Medium, 1 Low. Chips with reasons present. Suggested-cover line ("Was assignee until ...") absent because there are no other users. | PROBLEM P3 (13 items, not about 9; includes 4 SAM1 sample issues and KAN-1, KAN-2 not from the demo), P5 (Confluence message) | 0:30 |
| 3.7 Write it with Rovo | no such button | Note shown: "Rovo is off on this site, so Baton wrote each state of play from a template. Edit any line." Each item has a "Template" tag and three editable lines. Matches the no-Rovo path text except the quotation marks. | OK | 0:10 |
| 3.8 Preview page, Done | Clicked Preview page, read it, Done | Dialog "Preview the handover page. This is the Confluence page Baton will create." It reads well (note, "Needs attention this week", table). On a site with no Confluence the page cannot be created, and nothing says so here. | PROBLEM P5 | 0:40 |
| 3.9 Pass the baton | Clicked Pass the baton | Dialog "Pass the baton? Baton will do exactly this, as you: Skipped: Confluence is not available; Comment on 13 issues; Jira will also send its usual assignment emails." Clicked Pass the baton again. About 7 s. | OK (matches "Skipped: Confluence is not available") | 0:20 |
| 3.10 Success screen | Read | Title: "Baton passed, with 1 step to retry." Body: "someone was mentioned once on the handover page, and every item has its state of play." Counters: 13 issues commented, 0 assigned, 0 watchers added, 0 pages commented. Warning: "1 step did not go through. Everything else is done. Fix the cause below, then retry just those." Retry failed button. No cause is listed anywhere. Clicking Retry failed changes nothing. | PROBLEM P1 (high) | 1:30 |
| 3.10 Open an issue | Opened KAN-4 | Baton comment is there ("Handed over by Baton. Manu is away Dec 2 to Dec 14. No cover was named for it." plus the three lines). Posted under my own name (Manu Vamp), not "Baton". No cover, so no assignee change and no watcher change, as expected. The instruction says "from the Apps button in the issue view": the button is called "View app actions" (grid icon, top right of the title) and the menu entry "Baton handover" is inside it. | PROBLEM P8 (naming), otherwise OK | 1:30 |
| 3.10 Baton handover panel | Opened it | Panel text: "Handed over by Manu to someone on Nov 29, back Dec 14." State of play (Template), "Since the handover: Nothing has happened since the handover.", "Ask Baton about this issue". | PROBLEM P2 ("to someone") | 0:30 |
| 4.1 Simulate the time away | Welcome back tab > Simulate the time away (demo) | About 5 s. Message: "Simulated 3 of 4 changes. Open the steps for what did not work. Reassign back to you: No demo issue is assigned to a cover right now." The "steps" to open are not visible as a control. | PROBLEM P9 (expected with no cover, but reads as a failure) | 0:20 |
| 4.2 Panel after simulate | Not re-opened (time) | not tested | SKIPPED | - |
| 4.3 Covering tab | Opened | Empty state: "You are not covering anyone right now ... Load demo data to try Baton" plus the Simulate button | OK, matches ("owner sees empty state"). The "Load demo data to try Baton" block on this tab is confusing (data is already loaded). | 0:10 |
| 5.1 I'm back | Welcome back tab > I'm back | Recap in about 2 s | OK | 0:10 |
| 5.2 Read the letter | Read | "Welcome back, Manu. 1 closed, 1 decision, 1 waiting on you. someone had your back; here is what happened, most important first." Sections: Waiting on you (KAN-4, question quoted), Decided (KAN-7, quoted sentence, "a colleague (demo), Nov 29"), Closed (KAN-7, "Manu closed it on Nov 29."), Quiet (11 items listed). The "Came back to you" section is absent. The Waiting item reads "a asked you on Nov 29" (dangling "a"). | PROBLEM P2, P10 | 0:40 |
| 5.3 Catch me up with Rovo | Clicked | Nothing visible happened, no message, no new panel. Site has no Rovo, so the button should be hidden or explain itself (the instructions give no no-Rovo path for this step). | PROBLEM P11 | 0:20 |
| 5.4 Take my work back | Clicked, then Take back N issues | Plan dialog: "Nothing is still assigned to your cover by Baton." and all 13 items under "Left as they are: Not handed over". Button reads "Take back 0 issues". Result: "Handover returned, Nov 29. Your work is back with you. 0 issues reassigned to you, and someone had nothing to hand back. Everything someone else moved on was left alone." No Confluence "Returned on" line (no Confluence). | OK per no-cover path; PROBLEM P2, P12 | 0:40 |
| 7. Clean up | Demo data > Remove | No confirmation. After about 15-20 s: "Removed 8 demo items." Verified by search: 0 issues with label baton-demo remain. | OK | 0:30 |

## Problems

P1 (high). Pass the baton always ends as a partial failure on a Jira-only site.
Instruction text (3.9): "If your site has no Confluence ... the dialog says 'Skipped: Confluence is not available', and every Jira step still runs." Instruction (3.10): "The success screen shows each result and a link to the new Confluence page."
Screen: the dialog does say Skipped. But afterwards the headline is "Baton passed, with 1 step to retry." with an amber warning "1 step did not go through ... Fix the cause below, then retry just those." No cause is shown, "Retry failed" does nothing, and nothing says the page was skipped on purpose. The first thing a no-Confluence judge sees after the main action is "something failed".
Fix: do not count a skipped Confluence step as failed. Headline "Baton passed." plus a neutral line "Confluence page skipped: this site has no Confluence." Hide Retry failed unless a step really failed, and when it does, list the step and the reason. Add to the instructions: "On a Jira-only site the success screen has no page link; that is expected."

P2 (medium). "someone" appears in place of a name when there is no cover.
Seen in: success screen ("someone was mentioned once on the handover page"), panel ("Handed over by Manu to someone"), recap ("someone had your back", "a asked you"), take-back ("someone had nothing to hand back"). The instructions do not say a cover is needed, and their "no other users" path lets you continue, so a judge on a one-user site will hit all of these.
Fix: when there is no cover use neutral wording ("nobody was named as cover", "no cover") and never print a lowercase placeholder. The "a asked you" in the recap looks like a name that got cut to one letter; check the name source for the colleague.

P3 (low). Gather count differs from the instruction. "Baton lists about 9 items" vs 13 here: it also picked up KAN-1, KAN-2 (site's sample tasks) and four SAM1 issues assigned to the judge. Not wrong, but a judge expecting the 8 demo items may think something is off. Fix: say "about 8 demo items plus anything else assigned to you".

P4 (low). Cover search shows "No one matches “”." when the box is empty and "No one matches “a”" with no explanation. Fix: with one-user sites show "No other users on this site" and leave the field optional-looking. The instruction at 3.4 should also say "if the list is empty, skip it".

P5 (low). Confluence messages on a Jira-only site. (a) Gather shows the same paragraph twice: "Confluence is not reachable from Baton on this site. Connect Baton to Confluence to include pages and tasks.. Everything else was gathered." (double full stop, and the install instructions say Confluence is optional, so "Connect Baton to Confluence" is a nudge to a product the site does not have). (b) Preview page says "This is the Confluence page Baton will create." Fix: show the Confluence message once, drop the double full stop, and on no-Confluence sites label the preview "Preview of the handover summary (Confluence page not created on this site)".

P6 (low). Demo data load took longer than "14-21 s". I measured roughly 25-35 s (inexact). Two silent clicks before it started (see Tool note) made it look broken. Fix: update the number, and show the spinner immediately on click.

P7 (trivial). Instruction 3.2 says "Leave is selected"; the option is "On leave". Fix: change the instruction.

P8 (trivial). Instruction 3.10 says "open it from the Apps button in the issue view". In the new Jira issue view the button is named "View app actions" (grid-and-plus icon beside the title) and the menu entry is "Baton handover". Also the Baton comment is posted under the judge's own name. Fix: name the button as it appears and say the comment shows as you.

P9 (medium). Simulate on a no-cover handover reports "Simulated 3 of 4 changes. Open the steps for what did not work." There are no steps to open, and the reason ("No demo issue is assigned to a cover right now") is shown only in small text. Instruction 4.1 promises "one handed back to you". Fix: tell the judge up front that the hand-back needs a cover, or have the simulation create a cover-less version of the hand-back message; remove "Open the steps" when no steps are shown. Add to the instructions: "With no cover, the hand-back change is skipped."

P10 (low). Recap lacks the "Came back to you" section the instruction lists (it is only absent because of P9). The instruction 5.2 order should say sections only show when they have content.

P11 (medium). "Catch me up with Rovo" does nothing on a site without Rovo. No message, no disabled state. Instruction 3.7 describes a no-Rovo path for "Write it with Rovo", but 5.3 and 4.2 (Ask Baton) have none. Fix: hide the button when Rovo is off or show "Rovo is off on this site". Add a no-Rovo line to 5.3 in the instructions.

P12 (low). Take-back with nothing to take back: the dialog's first sentence says "Baton will reassign these to you and leave someone a short thank-you comment on each:" followed by "Nothing is still assigned ...", and then lists all 13 items as "Not handed over", although they were handed over in Leave mode. The confirm button reads "Take back 0 issues". Fix: reasons like "Kept by you (Leave)" and a button label "Mark handover as returned" when N is 0.

Other notes, no action needed: the Pass step takes about 7 s (instruction says 6.1 s), Gather and recap match the stated times. The "Demo data" panel works. Remove works with no confirmation and ended with "Removed 8 demo items." Jira's own pages are very noisy with console errors but Baton's iframe was stable.

## What a judge would think, screen by screen

- First load (run2-01): clear and calm, strong one-line promise ("Hand over your work, not just your tickets"). The yellow demo box is easy to find. The default project in the list is a sample project, which is a slip.
- Demo loaded (run2-02): clear. The sentence tells you what to do next.
- Gathered items (run2-03): impressive. Ranked cards with reason chips and a three-line state of play look like real work. The 13 count and the duplicated Confluence paragraph are mild noise.
- Preview: clear and a nice touch, but it promises a Confluence page the site cannot make.
- Pass confirm: clear and honest ("exactly this, as you"). No screenshot was captured: page screenshots timed out while the modal was open.
- Success view (run2-05): confusing. A judge sees "1 step to retry", cannot find the cause, presses Retry and nothing changes. This is the weakest moment of the run.
- Issue with the Baton comment (run2-06): impressive. A tidy, readable comment on the real issue, and the panel reads well.
- Simulate and Covering tab: confusing without a second user: "3 of 4" looks like an error and the Covering tab asks to load demo data that is already loaded.
- Welcome back recap (run2-07): impressive. The letter format with the quoted decision and the closed item is the best screen in the app. The "someone" and "a asked you" wording lets it down.
- Take-back (run2-08a plan, run2-08 result): acceptable but anticlimactic with 0 issues. Without a cover the third act has nothing to show.

## Could a judge complete all three acts?

Yes, mechanically: every step can be finished on a Jira-only, no-Rovo, one-user site, in about 6-7 minutes for a human. But two things weaken it: act 1 ends on a "1 step to retry" warning (P1), and acts 2 and 3 are thin without a second user (no handed-back item, take-back of 0). A judge can finish; the experience would be better if the instructions said that a cover and Confluence are needed to see the full result, or if the app gave a built-in fake cover on one-user sites.

## Screens (docs/screens/judge/)

run2-01-first-load.png, run2-02-demo-loaded.png, run2-03-gathered.png, run2-05-success.png, run2-06-issue-comment.png, run2-07-welcome-back.png, run2-08a-takeback-plan.png, run2-08-takeback-result.png. Missing: run2-04 (pass confirm; screenshot stalled with the modal open). Some screenshots are cropped to the left part of the page by the capture tool's viewport size.
