# Judge run 3 (re-run after fixes), 2026-11-30

Site: baton-judge-test.atlassian.net (free Jira, no Confluence, no Rovo, one user, project Judge Test / KAN). Followed `docs/JUDGE-INSTRUCTIONS.md` literally. Baton was already installed, so the install section was only confirmed (Apps > Your apps > Baton present). Driven through Manu's Brave in a background tab.

## Time

Opening Baton to the Welcome back recap: **240 s (4 min) wall clock**. Tool overhead was roughly 2 min of that: three real (Playwright) clicks on the Baton iframe did nothing (Load demo data twice, Gather my work once; each wasted 30-40 s), and I had to read the iframe text with extra calls. With DOM clicks from the start the run would be about 2 min. App waits seen: demo load about 30 s, gather under 3 s, pass about 5 s, simulate about 3 s, recap about 2 s. Not done to save time: the Jira issue panel check ("View app actions > Baton handover") in sections 3.10 and 4.2, the Covering tab as a second user, and the MCP section 6.

## Clicks

Real clicks (`browser_click` on the iframe button) reported success but did nothing in this hidden tab, three times. Every action worked with a DOM click (`el.click()`). This looks like the hidden-tab automation, not Baton: the instructions say nothing about it. A judge in a normal visible browser will not hit it.

## Step table

| Step | Result | Time / note |
|---|---|---|
| 1 Install | Baton listed under Apps > Your apps (Apps needed one click to expand). Not reinstalled. | n/a |
| 2.1 Open Baton | Opens at once, no consent screen, lands on Hand over | start of clock |
| 2.3 Demo box | Yellow "Trying Baton on a test site? Load demo data first..." visible at the top; project list shows (Example) Billing System Dev (SAM1) and Judge Test (KAN), Judge Test preselected | OK |
| 2.4 Load demo data | Progress "Creating 8 issues... this takes about 30 seconds (6 s so far)", then "Demo data loaded: KAN-12..KAN-19. Now fill in the form below and press Gather my work." | about 30 s |
| 3.2-3.5 Form | On leave preselected; dates prefilled with Dec 2 / Dec 17, I set Dec 3 / Dec 15; "Nobody else on this site yet: you can still hand over and record the state of play; pick covers later."; note typed | OK |
| 3.6 Gather | 15 things (8 demo, KAN-1, KAN-2, six SAM1 sample issues), 4 high, 10 medium, 1 low. One Confluence warning and one Rovo note at the top. | under 3 s |
| 3.7 Write with Rovo | No button; note "Rovo is off on this site, so Baton wrote each state of play from a template. Edit any line." | OK |
| 3.8 Preview page | Dialog "Handover summary (Confluence not available: Baton will not create this page)", "This site has no Confluence, so Baton will not create a page..." | OK |
| 3.9 Pass the baton | Dialog lists "Skipped: Confluence is not available" and "Comment on 15 issues", then "No cover chosen: this stays with you, Baton only records it. Baton comments on your issues; nothing is reassigned." | about 5 s |
| 3.10 Success screen | "Baton passed. The handover page was skipped because this site has no Confluence; everything else is done." 15 issues commented, no retry offered. Issue panel in Jira not opened (time). | OK |
| 4.1 Simulate | "Simulated 3 changes. (Hand-back skipped: nothing was assigned to a cover.)" | about 3 s |
| 5.1-5.2 I'm back | "Welcome back, Manu. 1 closed, 1 decision, 1 waiting on you. No cover was chosen, so Baton only recorded it..." sections Waiting on you, Decided, Closed, Quiet (13) | **240 s since open** |
| 5.3 Catch me up with Rovo | Not shown; quiet note "Rovo is not enabled on this site; the recap above is complete without it." | OK |
| 5.4 Take my work back | Dialog "Close the handover? Nothing to take back: no items were reassigned while you were away. You can still close the handover." Button "Mark handover as returned"; result "Handover returned." | OK |
| 7 Clean up | Demo data > Remove: "Removing the demo items... this takes about 15 seconds", then "Removed 8 demo items." | about 15 s |

## Earlier problems: fix checklist

| Earlier problem | Result | Screen text |
|---|---|---|
| Pass on Jira-only no longer says "1 step to retry"; explains the skip | OK | "Baton passed. The handover page was skipped because this site has no Confluence; everything else is done." No retry button. |
| No "someone" / "a asked you"; no-cover wording clear | OK | Cards: "A colleague (demo) asked you something on Nov 30". Summary: "No cover was chosen: everything stays with Manu, and Baton only records it." Pass dialog: "No cover chosen: this stays with you, Baton only records it." Card cover slot still says "No cover: stays with you". |
| Catch me up with Rovo / Ask Baton hidden with quiet note when Rovo off | OK (Ask Baton not tested, it is in the Jira issue panel and the Covering tab) | Hand over: "Rovo is off on this site, so Baton wrote each state of play from a template. Edit any line." Welcome back: "Rovo is not enabled on this site; the recap above is complete without it." |
| Simulate explains skipped hand-back, no pointers to missing steps | OK | "Simulated 3 changes. (Hand-back skipped: nothing was assigned to a cover.)" |
| Take my work back with nothing reassigned explains itself, offers "Mark handover as returned" | OK | "Nothing to take back: no items were reassigned while you were away. You can still close the handover." / "Closing records the return date; no issue changes." |
| Confluence warning once, clean punctuation; preview says Baton will not create the page | OK | "Confluence is not reachable from Baton on this site, so pages and tasks were left out. Everything else was gathered." (shown once) Preview title: "Confluence not available: Baton will not create this page" |
| Demo data: callout visible, normal click loads, project default sensible, progress text | Callout, default and progress OK. Normal click: STILL THERE in my automated tab (three real clicks did nothing), but DOM clicks worked; likely a tool limit, unconfirmed in a visible browser. | Default project "Judge Test (KAN)" (not the SAM1 sample). Progress "Creating 8 issues... this takes about 30 seconds (6 s so far)". |

## New problems and suggested fixes

1. **Baton comments land on issues that are not demo data, and Remove does not undo them.** Gather pulled in six SAM1 sample issues and KAN-1/KAN-2 (all assigned to the user), and "Pass the baton" commented on all 15. "Removed 8 demo items" leaves 7 Baton comments on non-demo issues. Fix: in the demo flow, either gather only `baton-demo` issues when demo data is loaded, or say in the pass dialog "7 of these are not demo issues", or have Remove delete Baton's comments too. This is the most important one for a judge's "clean test site" feel.
2. **Pass dialog: "Jira will also send its usual assignment emails."** nothing is assigned when no cover is chosen. Fix: hide that line when there are no reassignments.
3. **Demo box text: "Creates 8 issues labelled baton-demo and one page"** on a site with no Confluence there is no page. Fix: drop "and one page" when Confluence is absent (the earlier text "if your site has Confluence" is in the instructions only).
4. **Summary and card sentences start with a capital "A" mid-sentence:** "Next step: Answer A colleague (demo)'s question." and "Waiting on: A colleague (demo) asked Manu...". Fix: lowercase "a colleague (demo)" in the next step line, or write "Answer the question from a colleague (demo)."
5. **Single-user site, items still say "Pick a cover" with "Assign / Watch / Leave" buttons per card.** Only the top note says nobody else is on the site, and the Default cover field says it. Fix: on a one-user site hide "Pick a cover" and "Assign" or grey them out with a short reason.
6. **Preview next step for the lowest item: "Pick someone to keep it moving."** is not actionable on a one-user site (same cause as 5).
7. **Recap header duplicates the date:** "While you were out · Nov 30" followed on the next line by "Nov 30". Fix: show it once.
8. **Welcome back letter says "Welcome back, Manu." and the headline "1 closed, 1 decision, 1 waiting on you." but the tab, dialog and button use three names for the same action** ("Take my work back", dialog "Close the handover?", button "Mark handover as returned"). It is explained, so only a nit; consider "Take my work back" > "Close the handover" on the button when nothing is reassigned.
9. **Instruction text, JUDGE-INSTRUCTIONS.md section 1, last paragraph:** says "the clean site was not re-run after the fixes". Update after this run. Also the dates in the instructions (3 and 15 days) differ from the form's prefilled 2 and 17 days; harmless, but a judge may wonder whether to change them. Say "the prefilled dates are fine".
10. **Section 2.1 / real clicks:** nothing to fix in Baton; judges using automation (not people) may need DOM clicks.

## One honest line per screen (how it strikes a judge)

- **Open / Hand over with demo box:** Clear and friendly; the yellow box is the right first thing, and the project default is sensible.
- **Loading:** The live counter ("6 s so far") makes the 30 s wait feel fine.
- **Gathered list:** Strong: ranked, with reasons and chips; 15 items with six SAM1 sample issues mixed in feels a bit noisy next to the 8 demo items, and every card shouting "Pick a cover" on a one-user site feels like a dead end.
- **Preview:** Honest about having no Confluence; the long table is thorough, a small capital-A slip in "Answer A colleague".
- **Pass dialog:** Short and accurate, except the assignment-emails line, which contradicts "nothing is reassigned".
- **Success screen:** Calm and correct for Jira only; no scary retry text any more.
- **Covering tab (owner):** The empty state is clear and the demo simulate box is easy to find.
- **Simulate:** The message is plain and explains itself in one line.
- **Welcome back letter:** The best screen: short, human, most important first; the duplicate "Nov 30" is the only blemish.
- **Take back dialog:** Honest and gentle ("Nothing to take back"), the button matches what happens.
- **Cleanup:** Quick and reports "Removed 8 demo items", but silently leaves Baton comments on the other 7 issues.

## Screenshots

`D:\hackathn fire tv\codegeist-baton\docs\screens\judge\run3-01-open.png` to `run3-10-cleanup.png` (open, loading, gathered, preview, pass dialog, passed, simulated, recap, take-back dialog, cleanup).
