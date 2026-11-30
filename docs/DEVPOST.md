# Devpost submission text (paste-ready)

Paste-ready. Facts in this text come from the live runs on the demo site (`docs/live-test-log.md`, `docs/live-test-2.md`), the clean Jira-only judge run (`docs/judge-run-2.md`), the MCP check (`docs/mcp-check.md`) and the demo video notes (`video/README.md`). Every field below is final; copy each section into the Devpost field of the same name.

## Project name
Baton

## Tagline (max 60 characters)
Hand over your work, not just your tickets.

(43 characters. Alternative: "Out-of-office apps reassign tickets. Baton hands over work." is 59.)

## Category
Apps for Business Teams

## Bonus prizes
Best Agents (Rovo/Assignable agents) and Best app with Atlassian MCP. The two write-ups are under "Bonus prize write-ups" below. Not entered: Teamwork Graph, Marketplace.

## Links
- Install link (Jira and Confluence in one install): `https://developer.atlassian.com/console/install/d6057963-94ba-4612-87e2-4b8c3ff3a1c5?signature=AYABeAYud98uFix7Mo08f23uGuwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBa0zIKcpcwUGpWN4VN1fXsgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDCmrmRBvDOBxqJAJTAIBEIA71qho98bt9oRrKDtG%2FAzDzK2pL0K%2F51tu3D3UCey6bPA9kp1WS%2BsX9SmuvkIGv9leccsv9MkI3Jyvac0AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFWV2eLh5SUQLUhcovxtlrcAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMKzt9P1%2BWcspuzUauAgEQgDvRKLaxf9a3z%2F%2BqJ%2BS2YTRCNTuOTdk6zMDu%2B3v%2BTZH6lwXFxpUu5xVcZ7mAYfRzC066eSbLMvWt4T4ELQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAdYivem%2BczY7B%2BHQnhHFKdsAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAw60VKU%2FDsz7YQHlzcCARCAO4nv7l7Lk5jgyX4mNdxaNOk9qRon5MxVCAuwk%2F0pSD8zwWDeyZh%2BvRlWqB%2B9WF%2BqnEyrBYc7G1wFhy6BAgAAAAAMAAAQAAAAAAAAAAAAAAAAAGSM2WoWQ5UbuuKBemv5C5%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKNAQsdb1E5FB1TFnEwfKtC7W7TLY5g3SJ5%2BWgsQ%2FsM8KfTtGT53tbljOMZspbqslEYV81qsagOeU2h%2BqSYoSJxRsY%3D&product=jira&product=confluence`
- Demo video (YouTube, public): `https://youtu.be/n6NhG0UY1AU`
- Code repository (public, MIT): `https://github.com/manuvamp/codegeist-baton`
- Judge instructions (full): `https://github.com/manuvamp/codegeist-baton/blob/main/docs/JUDGE-INSTRUCTIONS.md`
- Privacy policy: `https://github.com/manuvamp/codegeist-baton/blob/main/PRIVACY.md`

---

## Inspiration

Everyone has inherited ten tickets with no context. Someone goes on leave or changes role, and their work lands on a colleague with a canned comment and a new assignee. The cover person does not know which item is about to bite, who asked a question that is still open, or what was already promised. Weeks later the person comes back to a full inbox and no account of what was decided without them.

We looked at what exists. Out-of-office apps for Jira move tickets to someone else. A few new apps list a person's issues and write a handover page. None of them stays with the work after the handover. The hard parts of a handover are the judgement before it (what is risky, what is waiting, who should take what) and the catching up after it. Baton is built around those two parts.

## What it does

Baton is a Forge app for Jira and Confluence that follows a handover from start to finish, in three acts.

**Act 1, before you go.** You give your dates, a default cover and an optional note. Baton gathers your assigned issues, issues where someone is waiting on an answer from you, work that falls due while you are away, pending Jira Service Management approvals (if your site uses them), and Confluence pages you own that have open comments or recent edits. It ranks each item by risk and shows the reason for every point ("Ryan Lee (demo) asked you something on Nov 29", "Overdue since Nov 25", "Blocks MSD-23"). It suggests a cover for each item and says why ("Was assignee until Nov 29", "Commented 3 times"). A Rovo agent writes three lines per item: where it stands, what it is waiting on, the next step. You edit anything, preview the Confluence page, and press Pass the baton. A confirm dialog lists exactly what will happen. Then Baton creates the Confluence handover page, comments on each issue, and assigns it to the cover or adds the cover as a watcher, as you. Without Confluence, or without a space you can create pages in, the Jira steps still run and the page step is shown as skipped. On our demo site the pass of 9 items took 6.1 seconds.

**Act 2, while you are out.** Baton keeps a ledger of what happens to the handed-over work: status changes, comments, reassignments, due date and priority changes. The person covering gets a Covering tab with one block per handover, each item with its state of play and what changed since. Each handed-over issue has a panel with the same history, and the cover can ask the Baton agent in Rovo "What do I need to know about MSD-22?". Changes people make in Jira reach the ledger within seconds.

**Act 3, when you are back.** The Welcome back tab reads like a letter: what is waiting on you, what came back to you, what was decided (the sentence quoted, with who said it and when), what closed, what is still with your cover, what stayed quiet. "Catch me up with Rovo" gives the recap in chat. "Take my work back" shows a plan first, then returns what Baton assigned to the cover, leaves anything that was reassigned elsewhere, and closes the handover.

Baton also works on sites without Confluence or Rovo. We completed all three acts on a clean Jira-only site with no Rovo and one user: the state of play comes from a template, the Rovo buttons are replaced by a note or hidden, the Confluence step is shown as skipped, and with no cover nothing is reassigned. That run found wording problems on these paths; they were fixed afterwards and are covered by unit tests, and we re-ran the clean site after the fixes on Nov 30: all three acts completed. Baton does not post to Slack or email, sync calendars, delegate approvals, or reassign anything without a click from the owner.

## How we built it

- **Deterministic core.** Gathering, risk ranking, cover suggestion, the template state of play, the ledger, decision detection, the recap and the take-back plan are pure TypeScript in `src/core` with no Forge imports, and 303 unit tests. We kept judgement that can be explained (why is this high risk?) out of the model and used Rovo only for the writing.
- **Forge layer.** Resolvers, Rovo action functions, Jira event triggers and an hourly scheduled trigger, Jira and Confluence REST calls, and Forge storage behind a small `Store` interface so the same code runs against an in-memory store in tests.
- **Custom UI.** React and Vite with Atlassian design tokens, three tabs and an issue panel in one bundle, light and dark.
- **Rovo.** A `rovo:agent` with seven actions, and a reusable `rovo:skill`. The agent writes the state of play and saves it into Baton's own draft with one narrow action, and answers cover and return questions from the read actions.
- **MCP.** A `rovo:mcp` server exposes the six read-only tools, with an open-source skill file (`docs/mcp-skill.md`) so a third-party agent knows when to call each. An outside MCP client built on the official MCP TypeScript SDK connected to the production endpoint with OAuth 2.1, listed the six tools and called three of them (the demo video shows its output).
- **Safety.** Writes to Jira and Confluence run as the signed-in user and only after a confirm dialog. Partial failures are reported item by item with a retry.
- **Data.** Everything stays in Forge storage. No outside service, no external network access, no Forge LLM calls.

## Challenges we ran into

- **Handover is mostly judgement.** Listing a person's tickets is easy. Deciding which three of forty matter, and saying why, is the work. We made every risk point carry a reason string and kept the ranking deterministic, so the user can see and trust it.
- **Showing acts 2 and 3 to a judge who cannot wait two weeks.** We added one-click demo data and a "Simulate the time away (demo)" button that makes the comments, closure and hand-back a real fortnight would. Demo comments are labelled "Demo:" and say who they are on behalf of, so nothing pretends to be a real colleague.
- **Platform edges.** Pending approvals cannot be handed over through the API, so Baton lists them under "Decide before you go" instead of pretending (the demo site has no approvals, so we have not seen that box live). Our live logs also showed that the platform's own event filter (`ignoreSelf`) drops every change the app makes itself, so Baton's pass and its demo simulation never reach the Jira trigger, while changes people make in Jira arrive in about 2 seconds. So the recap does not depend on the trigger: it reads Jira directly, and the simulate button records its own ledger entries.
- **Demo data on a real site.** Our first live run showed that the demo site's "colleagues" were service accounts, and that a "blocks" link came out reversed. We filter bot accounts out, fixed the link direction, and re-ran both on the live site.
- **An agent that writes, safely.** The Rovo save action is an `UPDATE`. We checked live that Rovo shows a "Please review" confirm card and the action runs reliably after "Confirm selected", so the owner always confirms what the agent saves.

## Accomplishments that we're proud of

- A handover that continues after the person has left: the part most existing tools leave out.
- Every ranking is explainable, and the app works without Rovo (templates) and without Confluence (the page step is skipped), as checked on a clean Jira-only site.
- One app that is a Jira page, an issue panel, a Rovo agent, a reusable skill and an MCP server, all backed by the same tested core.
- A judge can go from install link to a finished handover and recap on an empty site without waiting for dates. The app's own waiting adds up to roughly 1 to 1.5 minutes on the demo site with Rovo (demo data 20-30 s, gather 2-4 s, Rovo about 40 s, pass 6-7 s, simulate 3-5 s, recap 1-2 s). A tester who followed the instructions on a clean Jira-only site estimated about 6 to 7 minutes of real use from opening Baton to the Welcome back recap (an estimate, not a stopwatch time).
- Permissions that hold up: only the owner can change a handover, covers see only their own items, restricted comments are never stored as text, and demo data can only be removed by whoever loaded it.

## What we learned

- Rovo is at its best when it writes from facts a deterministic step has already gathered and ranked. The agent never has to guess.
- A tool that changes other people's tickets needs a confirm step that lists the exact changes, and honest reporting of partial failure.
- Demo data has to be built as carefully as the product, because it is what a reviewer actually sees.

## What's next for Baton

- Keep working through real-world edge cases: large projects, teams with many covers, handovers that span several months.
- Let a team lead start a handover for someone who has already left (admin-initiated offboarding).
- Read more sources into the handover where the platform allows it, such as Teamwork Graph, once we can verify what it returns.
- Marketplace listing once the app has been used on more than the demo site.

---

## Built with (tags)
Forge, Rovo, Rovo agent, Rovo skill, MCP, Jira, Confluence, TypeScript, React, Vite, Atlassian Design System, Forge storage, Node.js, Vitest

## How it meets the main technology requirement

Baton is built on Atlassian's Forge platform and integrates three Atlassian products and capabilities: Jira (a global page, an issue panel, issue event triggers, REST reads and writes), Confluence (page creation, comments and reads over REST) and Rovo (an agent, seven actions, a reusable skill and an MCP server). It is deployed to Forge and installable through an install link. All data is kept in Forge storage. It does not use the Forge LLM APIs; Rovo does the writing. Category: Apps for Business Teams.

## Bonus prize write-ups

### Best Agents (Rovo/Assignable agents)

Baton ships a `rovo:agent` named Baton, with seven `action` modules and a reusable `rovo:skill`.

- **The agent does real work in the product.** In "Write it with Rovo", the agent calls `get-handover-draft`, writes a three-line state of play for each item from the returned facts, and calls `save-state-of-play`. Rovo shows a "Please review" card for the save, the owner clicks "Confirm selected", and the cards in the Baton UI switch to "Written by Rovo" (about 40 seconds from the click on the demo site, nine items). It is not a chat wrapper: it is a step in a workflow that ends with the owner's confirmation. Verified end to end on the live demo site (in one of our two live runs the agent saved 8 of 9 items because it mis-wrote the Confluence page's id; we made the id handling more robust afterwards, and in the filmed run that followed all 9 cards were written by Rovo). "Ask Baton about this issue" and "Catch me up with Rovo" were also run live and answered from `get-issue-brief` and `get-recap`.
- **It serves three people.** The owner (writing the handover), the cover (`get-issue-brief`, `changes-since`, `get-handover`) and the owner again on return (`get-recap`, `whats-waiting-on-me`).
- **Actions are narrow and safe.** Six actions only read. One action writes, and only into Baton's own draft in Forge storage. Nothing in Jira or Confluence changes from the agent; those writes happen from Baton's UI after a confirm dialog. The agent identifies the caller from the invocation context, not from an input.
- **Reusable by other agents.** The `baton-handover` `rovo:skill` bundles the seven actions with instructions, so another Rovo agent can add handover and catch-up behaviour by using the skill. The skill's source is `skills/handover/SKILL.md` in the repository.
- **Grounded.** The prompt (`prompts/agent.md`) tells the agent to use only facts that actions return and to say "not recorded" when a fact is missing.

### Best app with Atlassian MCP

Baton exposes a `rovo:mcp` server named Baton with six read-only tools: `get-handover`, `whats-waiting-on-me`, `get-issue-brief`, `changes-since`, `get-recap` and `get-handover-draft`.

- **Useful from outside Atlassian.** Any MCP client that supports remote servers with OAuth can ask "What is waiting on me?" or "What do I need to know about MSD-22?" and get Baton's answer. The tools act as the signed-in user and return only what that user can see.
- **Verified with an outside client.** On the production install, a client built on the official MCP TypeScript SDK completed OAuth 2.1 (dynamic client registration, PKCE), listed the six tools by their bare names (`get-handover-draft`, `get-handover`, `whats-waiting-on-me`, `changes-since`, `get-issue-brief`, `get-recap`) and called `get-handover`, `whats-waiting-on-me` and `get-issue-brief`. On the production site at that moment there was no handover and no demo data, so the answers were the honest empty ones; an earlier run against the development install returned four real waiting-on-you issues. The other three tools were listed but not called. Claude Code itself was not run against the endpoint.
- **Honest about permissions.** Atlassian's consent screen lists "Read, Write and Search" for Baton. That is Atlassian's generic wording; every Baton MCP tool is a read-only GET action.
- **Connect in one command.** For Claude Code the suggested command is `claude mcp add --transport http baton https://mcp.atlassian.com/forge/d6057963-94ba-4612-87e2-4b8c3ff3a1c5`, then `/mcp` to sign in (not run by us; the SDK client used the same URL). A site admin enables the tools once: admin.atlassian.com > Apps > Sites > (site) > Connected apps > Installed apps > Baton > View app details > Tools > "Expose tools to MCP-compatible apps" > Enable tools.
- **An open-source skill.md for third-party agents.** `docs/mcp-skill.md` (MIT) tells any agent which tool to call for which question and how to present the answer: use only returned facts, cite issue keys, put what is waiting on the person first. It also mentions a reported consent quirk and an untested workaround; we did not meet that quirk in our own tests.
- **Writes stay with the owner.** Passing the baton, taking work back and saving the state of play are not exposed over MCP, because they need the owner to confirm in Baton.

## Testing instructions field

Paste everything between the two lines.

---
Baton is installed from one link. It works on an empty site: it can load its own demo data, so you can try all three acts without waiting for dates. Full steps, with every screen and troubleshooting: https://github.com/manuvamp/codegeist-baton/blob/main/docs/JUDGE-INSTRUCTIONS.md

Install link (site admin; one install covers Jira, and Confluence if the site has it):
https://developer.atlassian.com/console/install/d6057963-94ba-4612-87e2-4b8c3ff3a1c5?signature=AYABeAYud98uFix7Mo08f23uGuwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBa0zIKcpcwUGpWN4VN1fXsgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDCmrmRBvDOBxqJAJTAIBEIA71qho98bt9oRrKDtG%2FAzDzK2pL0K%2F51tu3D3UCey6bPA9kp1WS%2BsX9SmuvkIGv9leccsv9MkI3Jyvac0AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFWV2eLh5SUQLUhcovxtlrcAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMKzt9P1%2BWcspuzUauAgEQgDvRKLaxf9a3z%2F%2BqJ%2BS2YTRCNTuOTdk6zMDu%2B3v%2BTZH6lwXFxpUu5xVcZ7mAYfRzC066eSbLMvWt4T4ELQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAdYivem%2BczY7B%2BHQnhHFKdsAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAw60VKU%2FDsz7YQHlzcCARCAO4nv7l7Lk5jgyX4mNdxaNOk9qRon5MxVCAuwk%2F0pSD8zwWDeyZh%2BvRlWqB%2B9WF%2BqnEyrBYc7G1wFhy6BAgAAAAAMAAAQAAAAAAAAAAAAAAAAAGSM2WoWQ5UbuuKBemv5C5%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKNAQsdb1E5FB1TFnEwfKtC7W7TLY5g3SJ5%2BWgsQ%2FsM8KfTtGT53tbljOMZspbqslEYV81qsagOeU2h%2BqSYoSJxRsY%3D&product=jira&product=confluence

Steps:
1. Open the install link, click Get app, pick your site, accept the permissions and click Install. When it says "Installation successful", click Cancel to close the dialog.
2. In Jira, open Apps in the left sidebar, then Baton. If a consent screen asks you to Allow access, click it.
3. On the Hand over tab, use the yellow box "Trying Baton on a test site? Load demo data first": pick a Jira project where you can create issues and click Load demo data (20 to 35 seconds). It creates 8 issues labelled baton-demo, assigned to you, and a Confluence page if the site has Confluence. Demo comments start with "Demo:".
4. Act 1, before you go: the form pre-fills Away from and Back on (2 and 17 days from today); keep them. Pick a default cover if the site has another user (otherwise skip it). Click Gather my work, then Write it with Rovo. Rovo shows a "Please review" card: click Confirm selected, or nothing is saved. The cards switch to "Written by Rovo" in about 40 seconds. Click Preview page, then Pass the baton, choose a Confluence space and confirm.
5. Act 2, while you are away: click Simulate the time away (demo) on the Covering or Welcome back tab. Open a handed-over issue in Jira, click View app actions (the grid icon beside the title), then Baton handover, to see the panel and the ledger. Ask Baton about this issue opens Rovo.
6. Act 3, when you are back: on the Welcome back tab click I'm back to read the letter, then Catch me up with Rovo, then Take my work back and confirm.
7. Optional, MCP: a site admin enables Tools > "Expose tools to MCP-compatible apps" for Baton in admin.atlassian.com, then run: claude mcp add --transport http baton https://mcp.atlassian.com/forge/d6057963-94ba-4612-87e2-4b8c3ff3a1c5
   The endpoint was checked with an outside MCP client on the official SDK, not with Claude Code.
8. Clean up: Demo data (top right) > Remove.

Requires an Atlassian Cloud site with Jira. Confluence is optional (without it Baton skips only the page step). Without Rovo, Baton writes each state of play from a template and hides or replaces the Rovo buttons. Tested on the Forge demo site (Jira, Confluence, Rovo) and on a clean Jira-only site. The app's own waiting is about 1 to 1.5 minutes with Rovo; a clean-site tester estimated 6 to 7 minutes of real use from opening Baton to the Welcome back recap.
---

## Gallery images

Eight real screenshots of the live app, in the order to upload. Devpost recommends 3:2; these are 2546x1400 PNGs (about 1.82:1), each 0.2 to 0.5 MB (the limit is 5 MB), so crop to 3:2 in the Devpost editor or upload them as they are. Paths are relative to the repository root.

1. `docs/screens/live2/04-gathered.png`: Gathered work, ranked by risk, with a reason for every point and a suggested cover for each item.
2. `docs/screens/live/03-written-by-rovo.png`: Rovo has written the state of play for the items; each card says "Written by Rovo". (From the first live run on the development install, so the Jira sidebar shows a "Dev" label.)
3. `docs/screens/live/06-success.png`: The baton has been passed: a Confluence page, a comment, an assignment and a watcher for each issue, as the signed-in user. (Same run, "Dev" label.)
4. `docs/screens/live2/11-confluence-page.png`: The Confluence handover page: one mention per cover, the owner's note and what needs attention this week.
5. `docs/screens/live2/14-issue-panel.png`: The Baton handover panel on a Jira issue: who handed it to whom, the three lines, and what changed since.
6. `docs/screens/live2/15-ask-baton.png`: "Ask Baton about this issue": the Rovo agent answers from the handover and the ledger.
7. `docs/screens/live2/19-catch-me-up.png`: Welcome back, the letter, with "Catch me up with Rovo" giving the same recap in chat.
8. `docs/screens/live2/20-take-back-plan.png`: Take my work back shows a plan first: what returns to the owner and what is left alone.

Alternates: `docs/screens/live2/21-take-back-result.png` (the handover returned) and `docs/screens/live2/08-preview-page.png` (the page preview). Images 1 and 4 to 8 are from the production install. Some other `live2` captures (`07`, `09`, `10`, `18`) show a Rovo chat reply that says one item was skipped, from the run where the agent mis-wrote the page id; they are left out of this list on purpose. The YouTube video has no custom thumbnail (the upload did not take), so use image 1 as the cover image if Devpost asks for one.
