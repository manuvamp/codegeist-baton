# Devpost submission text (paste-ready)

Facts in this text come from the live runs on the demo site (`docs/live-test-log.md`, `docs/mcp-check.md`). Markers that start with `[VERIFY-` are still open and must be resolved or deleted before pasting. Placeholders in angle brackets (`https://youtu.be/n6NhG0UY1AU`) are filled in at submission.

## Project name
Baton

## Tagline (max 60 characters)
Hand over your work, not just your tickets.

(43 characters. Alternative: "Out-of-office apps reassign tickets. Baton hands over work." is 59.)

## Category
Apps for Business Teams

## Bonus prizes
Best Agents (Rovo/Assignable agents) and Best app with Atlassian MCP. Not entered: Teamwork Graph, Marketplace.

## Links
- Install link (Jira and Confluence in one install): `https://developer.atlassian.com/console/install/d6057963-94ba-4612-87e2-4b8c3ff3a1c5?signature=AYABeAYud98uFix7Mo08f23uGuwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBa0zIKcpcwUGpWN4VN1fXsgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDCmrmRBvDOBxqJAJTAIBEIA71qho98bt9oRrKDtG%2FAzDzK2pL0K%2F51tu3D3UCey6bPA9kp1WS%2BsX9SmuvkIGv9leccsv9MkI3Jyvac0AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFWV2eLh5SUQLUhcovxtlrcAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMKzt9P1%2BWcspuzUauAgEQgDvRKLaxf9a3z%2F%2BqJ%2BS2YTRCNTuOTdk6zMDu%2B3v%2BTZH6lwXFxpUu5xVcZ7mAYfRzC066eSbLMvWt4T4ELQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAdYivem%2BczY7B%2BHQnhHFKdsAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAw60VKU%2FDsz7YQHlzcCARCAO4nv7l7Lk5jgyX4mNdxaNOk9qRon5MxVCAuwk%2F0pSD8zwWDeyZh%2BvRlWqB%2B9WF%2BqnEyrBYc7G1wFhy6BAgAAAAAMAAAQAAAAAAAAAAAAAAAAAGSM2WoWQ5UbuuKBemv5C5%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKNAQsdb1E5FB1TFnEwfKtC7W7TLY5g3SJ5%2BWgsQ%2FsM8KfTtGT53tbljOMZspbqslEYV81qsagOeU2h%2BqSYoSJxRsY%3D&product=jira&product=confluence`
- Demo video (YouTube, public): `https://youtu.be/n6NhG0UY1AU`
- Code repository: `https://github.com/manuvamp/codegeist-baton` (private until submission needs it public; the privacy policy URL on the app's distribution form points into this repository, so it must be public before judging)
- Judge instructions: `docs/JUDGE-INSTRUCTIONS.md` in the repository (paste the same text into the "testing instructions" field)

---

## Inspiration

Everyone has inherited ten tickets with no context. Someone goes on leave or changes role, and their work lands on a colleague with a canned comment and a new assignee. The cover person does not know which item is about to bite, who asked a question that is still open, or what was already promised. Weeks later the person comes back to a full inbox and no account of what was decided without them.

We looked at what exists. Out-of-office apps for Jira move tickets to someone else. A few new apps list a person's issues and write a handover page. None of them stays with the work after the handover. The hard parts of a handover are the judgement before it (what is risky, what is waiting, who should take what) and the catching up after it. Baton is built around those two parts.

## What it does

Baton is a Forge app for Jira and Confluence that follows a handover from start to finish, in three acts.

**Act 1, before you go.** You give your dates, a default cover and an optional note. Baton gathers your assigned issues, issues where someone is waiting on an answer from you, work that falls due while you are away, pending Jira Service Management approvals (if your site uses them), and Confluence pages you own that have open comments or recent edits. It ranks each item by risk and shows the reason for every point ("Arjun asked you something on Dec 17", "Overdue since Dec 16", "Blocks SHOP-150"). It suggests a cover for each item and says why ("Was assignee until Oct 4", "Commented 3 times"). A Rovo agent writes three lines per item: where it stands, what it is waiting on, the next step. You edit anything, preview the Confluence page, and press Pass the baton. A confirm dialog lists exactly what will happen. Then Baton creates the Confluence handover page, comments on each issue, and assigns it to the cover or adds the cover as a watcher, as you. Without Confluence, or without a space you can create pages in, the Jira steps still run and the page step is shown as skipped. On our demo site the pass of 9 items took 6.1 seconds.

**Act 2, while you are out.** Baton keeps a ledger of what happens to the handed-over work: status changes, comments, reassignments, due date and priority changes. The person covering gets a Covering tab with one block per handover, each item with its state of play and what changed since. Each handed-over issue has a panel with the same history, and the cover can ask the Baton agent in Rovo "What do I need to know about PAY-12?". Changes people make in Jira reach the ledger within seconds.

**Act 3, when you are back.** The Welcome back tab reads like a letter: what is waiting on you, what came back to you, what was decided (the sentence quoted, with who said it and when), what closed, what is still with your cover, what stayed quiet. "Catch me up with Rovo" gives the recap in chat. "Take my work back" shows a plan first, then returns what Baton assigned to the cover, leaves anything that was reassigned elsewhere, and closes the handover.

Without Rovo, Baton uses its template state of play and replaces the Rovo button with a note. [VERIFY-NO-ROVO: not yet verified live on a site without Rovo; a clean free test site is being created to check it.] Baton does not post to Slack or email, sync calendars, delegate approvals, or reassign anything without a click from the owner.

## How we built it

- **Deterministic core.** Gathering, risk ranking, cover suggestion, the template state of play, the ledger, decision detection, the recap and the take-back plan are pure TypeScript in `src/core` with no Forge imports, and 268 unit tests. We kept judgement that can be explained (why is this high risk?) out of the model and used Rovo only for the writing.
- **Forge layer.** Resolvers, Rovo action functions, Jira event triggers and an hourly scheduled trigger, Jira and Confluence REST calls, and Forge storage behind a small `Store` interface so the same code runs against an in-memory store in tests.
- **Custom UI.** React and Vite with Atlassian design tokens, three tabs and an issue panel in one bundle, light and dark.
- **Rovo.** A `rovo:agent` with seven actions, and a reusable `rovo:skill`. The agent writes the state of play and saves it into Baton's own draft with one narrow action, and answers cover and return questions from the read actions.
- **MCP.** A `rovo:mcp` server exposes the six read-only tools, with an open-source `skill.md` so a third-party agent knows when to call each. An outside MCP client built on the official MCP TypeScript SDK connected to the production endpoint with OAuth 2.1, listed the six tools and called three of them.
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
- Every ranking is explainable, and the whole app works without Rovo.
- One app that is a Jira page, an issue panel, a Rovo agent, a reusable skill and an MCP server, all backed by the same tested core.
- A judge can go from install link to a finished handover and recap on an empty site without waiting for dates. The app's own waiting adds up to about 70 seconds on the demo site: demo data 14-21 s, gather 2.4 s, Rovo about 40 s, pass 6.1 s, simulate about 4 s, recap 1.4 s. [VERIFY-TIMED-RUN: a fresh person following the instructions has not been timed.]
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

- **The agent does real work in the product.** In "Write it with Rovo", the agent calls `get-handover-draft`, writes a three-line state of play for each item from the returned facts, and calls `save-state-of-play`. Rovo shows a "Please review" card for the save, the owner clicks "Confirm selected", and the cards in the Baton UI switch to "Written by Rovo" (about 40 seconds from the click on the demo site, nine items). It is not a chat wrapper: it is a step in a workflow that ends with the owner's confirmation. Verified end to end on the live demo site. "Ask Baton about this issue" and "Catch me up with Rovo" were also run live and answered from `get-issue-brief` and `get-recap`.
- **It serves three people.** The owner (writing the handover), the cover (`get-issue-brief`, `changes-since`, `get-handover`) and the owner again on return (`get-recap`, `whats-waiting-on-me`).
- **Actions are narrow and safe.** Six actions only read. One action writes, and only into Baton's own draft in Forge storage. Nothing in Jira or Confluence changes from the agent; those writes happen from Baton's UI after a confirm dialog. The agent identifies the caller from the invocation context, not from an input.
- **Reusable by other agents.** The `baton-handover` `rovo:skill` bundles the seven actions with instructions, so another Rovo agent can add handover and catch-up behaviour by using the skill. The skill's source is `skills/handover/SKILL.md` in the repository.
- **Grounded.** The prompt (`prompts/agent.md`) tells the agent to use only facts that actions return and to say "not recorded" when a fact is missing.

### Best app with Atlassian MCP

Baton exposes a `rovo:mcp` server named Baton with six read-only tools: `get-handover`, `whats-waiting-on-me`, `get-issue-brief`, `changes-since`, `get-recap` and `get-handover-draft`.

- **Useful from outside Atlassian.** Any MCP client that supports remote servers with OAuth can ask "What is waiting on me?" or "What do I need to know about PAY-12?" and get Baton's answer. The tools act as the signed-in user and return only what that user can see.
- **Verified with an outside client.** On the production install, a client built on the official MCP TypeScript SDK completed OAuth 2.1 (dynamic client registration, PKCE), listed the six tools by their bare names (`get-handover-draft`, `get-handover`, `whats-waiting-on-me`, `changes-since`, `get-issue-brief`, `get-recap`) and got real answers from `get-handover`, `whats-waiting-on-me` and `get-issue-brief`. The other three were listed but not called. Claude Code itself was not run against the endpoint.
- **Honest about permissions.** Atlassian's consent screen lists "Read, Write and Search" for Baton. That is Atlassian's generic wording; every Baton MCP tool is a read-only GET action.
- **Connect in one command.** For Claude Code the suggested command is `claude mcp add --transport http baton https://mcp.atlassian.com/forge/d6057963-94ba-4612-87e2-4b8c3ff3a1c5`, then `/mcp` to sign in (not run by us; the SDK client used the same URL). A site admin enables the tools once: admin.atlassian.com > Apps > Sites > (site) > Connected apps > Installed apps > Baton > View app details > Tools > "Expose tools to MCP-compatible apps" > Enable tools.
- **An open-source skill.md for third-party agents.** `docs/mcp-skill.md` (MIT) tells any agent which tool to call for which question and how to present the answer: use only returned facts, cite issue keys, put what is waiting on the person first. It also mentions a reported consent quirk and an untested workaround; we did not meet that quirk in our own tests.
- **Writes stay with the owner.** Passing the baton, taking work back and saving the state of play are not exposed over MCP, because they need the owner to confirm in Baton.

## Testing instructions field
See `docs/JUDGE-INSTRUCTIONS.md`. Short version: open the install link (one install covers Jira and Confluence), open Apps > Baton, Demo data > Load, Hand over tab > fill dates and cover > Gather > Write it with Rovo > Pass the baton, then Simulate the time away (demo), Welcome back > I'm back > Take my work back. When Rovo shows a "Please review" card, click Confirm selected. Requires an Atlassian Cloud site with Jira and Confluence; Rovo for the agent steps (templates are used without it [VERIFY-NO-ROVO: not yet verified live]).
