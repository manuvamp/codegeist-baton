# Baton demo video: script and shot list

Target length 4:15 (hard limit 4:30; the rules say under 5:00). Narration about 560 words at about 140 words a minute, recorded as a voiceover after the screen capture. Everything on screen is the real, live app on the demo site: no mockups, no slides. Each [VERIFY] depends on the live test: check the screen matches the narration before recording, and change the narration, not the screen, if they differ.

## Recording notes

- Capture at 1920x1080, browser zoom 110 to 125 percent so text is readable at 720p. One take per shot, trim in the edit.
- Start from an empty state: no handover, no demo data (so "Demo data > Load" is shown for real). Sign in as the owner. Pick a cover who is a real user on the site.
- Cut the waiting (gathering, Rovo writing, Load) with a speed-up of 2x to 4x, and show a small "2x" tag on screen when you do.
- Use a different browser window or a second user session for the Covering tab. If one session is simpler, say "Now the cover's view" over the same user; the Covering tab shows the same blocks.
- Hide the browser bookmarks and any personal email or account names that are not the demo users.
- No music, or royalty-free music only. No third-party logos beyond the Atlassian product screens themselves.
- Add on-screen labels (small text, lower left) at the start of each act: "Act 1. Before you go", "Act 2. While you are out", "Act 3. When you are back".

## Shot list and narration

| # | Time | On screen | Exact action | Narration |
|---|---|---|---|---|
| 1 | 0:00-0:15 | A Jira list of ten issues assigned to one person, then one issue open with no comments | Scroll the list slowly, open one issue, show the empty comment area | Everyone has inherited ten tickets with no context. A colleague goes on leave, the tickets change owner, and nothing else moves. Which one is about to bite? Who is still waiting on an answer? |
| 2 | 0:15-0:23 | Baton page in Jira (Apps > Baton), Hand over tab, empty state | Open Apps > Baton | This is Baton. Out-of-office apps reassign your tickets. Baton hands over your work, in three acts: before you go, while you are out, and when you are back. |
| 3 | 0:23-0:35 | Demo data popover | Click Demo data, choose a project, click Load, show the success message (2x) | On an empty site, one click loads demo data: eight issues and a Confluence page, assigned to me. Demo comments are labelled, so nothing pretends to be a real colleague. |
| 4 | 0:35-0:50 | Hand over form | Leave is selected. Set Away from (in 3 days) and Back on (15 days later). Type a name in Default cover and pick it. Type the note "Reachable on phone for P1 only." Click Gather my work (2x while it loads) | Act one. I am going on leave for two weeks. I give Baton my dates, a default cover and a note, and press Gather. It reads my Jira and Confluence work. |
| 5 | 0:50-1:08 | Results screen: summary bar, then High risk cards | Scroll to the first high-risk card. Hover or point at the chips (question waiting on me, overdue, blocks another issue). Point at the cover picker and its reason line | Everything is ranked by risk, and every point has a reason: a question waiting on me, overdue, it blocks another issue. Each item gets a suggested cover with a reason, like "was assignee until last week". [VERIFY] |
| 6 | 1:08-1:32 | Same page, then the Rovo panel, then cards updating | Click Write it with Rovo. Show the Rovo panel with the Baton agent working. Return to the Baton tab: cards fill in and show "Written by Rovo" (2x). Edit one line | Now Rovo writes the state of play for each item: where it stands, what it is waiting on, and the next step. The agent reads the facts Baton gathered and saves its lines back into my draft. If Rovo is off, Baton writes the same lines from a template. I can edit any of them. [VERIFY] |
| 7 | 1:32-1:55 | Preview page, Pass the baton dialog, success screen, Confluence page, one Jira issue | Click Preview page, then Done. Click Pass the baton, pick the space, show the list of what will happen, confirm. On the success screen click the page link. In Confluence scroll the handover page. Open one Jira issue and show the Baton comment and the panel | Before anything changes, Baton lists exactly what it will do. I pass the baton. It creates a Confluence handover page, comments on each issue, and assigns it to the cover, as me. One mention at the top tells the cover what needs attention this week. [VERIFY] |
| 8 | 1:55-2:10 | Covering tab (or Welcome back tab) with the button | Show Simulate the time away (demo) and click it | Weeks go by. To show them without waiting, this demo button makes the changes a team would make: a decision, a question for me, one issue closed, one handed back. |
| 9 | 2:10-2:30 | Covering tab | Show the "You are covering N things" heading. Open one block and point at the state of play and the "Since the handover" lines. Open the issue panel on one issue | Act two. Now I am the cover. The Covering tab shows what I am covering, and what has changed since the handover, item by item. On the issue itself, the same history is in a panel. [VERIFY] |
| 10 | 2:30-2:48 | Rovo chat with the Baton agent | Click Ask Baton on one item. The Rovo panel opens with the question. Show the answer | I can ask the agent what I need to know about this issue. The answer comes from the handover and the ledger, not a guess: who handed it over, what changed, and what to do next. [VERIFY] |
| 11 | 2:48-3:10 | Welcome back tab, then the letter | Click I'm back. Scroll the letter: the headline, Waiting on you, Came back to you, Decided with a quote, Closed, Still with the cover, Quiet | Act three. I am back. Baton reads Jira again, so the letter is right even if an event was missed. What is waiting on me comes first. Then decisions, with the sentence quoted and who said it. Then what closed, and what stayed with my cover. [VERIFY] |
| 12 | 3:10-3:25 | Rovo chat | Click Catch me up with Rovo. Show the recap answer starting with what is waiting | Catch me up with Rovo gives the same recap in chat. Judging runs into January, so you may be coming back from time away yourself. This is the letter most of us would like waiting for us. [VERIFY] |
| 13 | 3:25-3:45 | Take my work back dialog, then the result | Click Take my work back. Show the plan (what returns, what is left alone). Click Take back N issues. Show the result and the Confluence page's "Returned on" line | Take my work back shows a plan first. What Baton assigned to the cover returns to me. Anything someone moved elsewhere stays where it is. Then the handover closes. [VERIFY] |
| 14 | 3:45-4:03 | Terminal with Claude Code | Paste the `claude mcp add` line (type it live, URL ending in the app id). Run /mcp, show baton connected. Ask "What is waiting on me?" and show the answer | Baton also exposes read-only tools over MCP. In Claude Code, one command adds the server. I ask what is waiting on me, and get Baton's answer, as me. An open source skill file tells any agent when to call each tool. [VERIFY] |
| 15 | 4:03-4:15 | Baton Hand over tab, then the repo README on screen | Cut to the Baton header, then the README title | Baton is a Forge app. The logic is deterministic and tested, Rovo does the writing, and your data stays inside Atlassian. Out-of-office apps reassign your tickets. Baton hands over your work. |

## Narration only (for the voiceover take)

1. Everyone has inherited ten tickets with no context. A colleague goes on leave, the tickets change owner, and nothing else moves. Which one is about to bite? Who is still waiting on an answer?
2. This is Baton. Out-of-office apps reassign your tickets. Baton hands over your work, in three acts: before you go, while you are out, and when you are back.
3. On an empty site, one click loads demo data: eight issues and a Confluence page, assigned to me. Demo comments are labelled, so nothing pretends to be a real colleague.
4. Act one. I am going on leave for two weeks. I give Baton my dates, a default cover and a note, and press Gather. It reads my Jira and Confluence work.
5. Everything is ranked by risk, and every point has a reason: a question waiting on me, overdue, it blocks another issue. Each item gets a suggested cover with a reason, like "was assignee until last week".
6. Now Rovo writes the state of play for each item: where it stands, what it is waiting on, and the next step. The agent reads the facts Baton gathered and saves its lines back into my draft. If Rovo is off, Baton writes the same lines from a template. I can edit any of them.
7. Before anything changes, Baton lists exactly what it will do. I pass the baton. It creates a Confluence handover page, comments on each issue, and assigns it to the cover, as me. One mention at the top tells the cover what needs attention this week.
8. Weeks go by. To show them without waiting, this demo button makes the changes a team would make: a decision, a question for me, one issue closed, one handed back.
9. Act two. Now I am the cover. The Covering tab shows what I am covering, and what has changed since the handover, item by item. On the issue itself, the same history is in a panel.
10. I can ask the agent what I need to know about this issue. The answer comes from the handover and the ledger, not a guess: who handed it over, what changed, and what to do next.
11. Act three. I am back. Baton reads Jira again, so the letter is right even if an event was missed. What is waiting on me comes first. Then decisions, with the sentence quoted and who said it. Then what closed, and what stayed with my cover.
12. Catch me up with Rovo gives the same recap in chat. Judging runs into January, so you may be coming back from time away yourself. This is the letter most of us would like waiting for us.
13. Take my work back shows a plan first. What Baton assigned to the cover returns to me. Anything someone moved elsewhere stays where it is. Then the handover closes.
14. Baton also exposes read-only tools over MCP. In Claude Code, one command adds the server. I ask what is waiting on me, and get Baton's answer, as me. An open source skill file tells any agent when to call each tool.
15. Baton is a Forge app. The logic is deterministic and tested, Rovo does the writing, and your data stays inside Atlassian. Out-of-office apps reassign your tickets. Baton hands over your work.

## YouTube

**Title:** Baton: hand over your work, not just your tickets (Jira, Confluence, Rovo) | Codegeist 2026

**Description (30 words):** Baton hands over Jira and Confluence work before leave, keeps a ledger while you are away, and catches you up when you are back. Forge app, Rovo agent, MCP tools.

After the 30 words, add the install link, the repository link and the line "Codegeist 2026, category Apps for Business Teams, bonus prizes: Best Agents, Best app with Atlassian MCP."
