# Devpost submission text (paste-ready)

Anything marked [VERIFY] depends on the live end-to-end test and must be confirmed before pasting.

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
- Install link: `<INSTALL_LINK>`
- Demo video (YouTube, public): `<VIDEO_URL>`
- Code repository: `<REPO_URL>`
- Judge instructions: `docs/JUDGE-INSTRUCTIONS.md` in the repository (paste the same text into the "testing instructions" field)

---

## Inspiration

Everyone has inherited ten tickets with no context. Someone goes on leave or changes role, and their work lands on a colleague with a canned comment and a new assignee. The cover person does not know which item is about to bite, who asked a question that is still open, or what was already promised. Weeks later the person comes back to a full inbox and no account of what was decided without them.

We looked at what exists. Out-of-office apps for Jira move tickets to someone else. A few new apps list a person's issues and write a handover page. None of them stays with the work after the handover. The hard parts of a handover are the judgement before it (what is risky, what is waiting, who should take what) and the catching up after it. Baton is built around those two parts.

## What it does

Baton is a Forge app for Jira and Confluence that follows a handover from start to finish, in three acts.

**Act 1, before you go.** You give your dates, a default cover and an optional note. Baton gathers your assigned issues, issues where someone is waiting on an answer from you, work that falls due while you are away, pending Jira Service Management approvals, and Confluence pages you own that have open comments or recent edits. It ranks each item by risk and shows the reason for every point ("Arjun asked you something on Dec 17", "Overdue since Dec 16", "Blocks SHOP-150"). It suggests a cover for each item and says why ("Was assignee until Oct 4", "Commented 3 times"). A Rovo agent writes three lines per item: where it stands, what it is waiting on, the next step. You edit anything, preview the Confluence page, and press Pass the baton. A confirm dialog lists exactly what will happen. Then Baton creates the Confluence handover page, comments on each issue, and assigns it to the cover or adds the cover as a watcher, as you.

**Act 2, while you are out.** Baton keeps a ledger of what happens to the handed-over work: status changes, comments, reassignments, due date and priority changes. The person covering gets a Covering tab with one block per handover, each item with its state of play and what changed since. Each handed-over issue has a panel with the same history, and the cover can ask the Baton agent in Rovo "What do I need to know about PAY-12?".

**Act 3, when you are back.** The Welcome back tab reads like a letter: what is waiting on you, what came back to you, what was decided (the sentence quoted, with who said it and when), what closed, what is still with your cover, what stayed quiet. "Catch me up with Rovo" gives the recap in chat. "Take my work back" shows a plan first, then returns what Baton assigned to the cover, leaves anything that was reassigned elsewhere, and closes the handover.

Without Rovo, Baton still works: every step Rovo does has a template fallback. Baton does not post to Slack or email, sync calendars, delegate approvals, or reassign anything without a click from the owner.

## How we built it

- **Deterministic core.** Gathering, risk ranking, cover suggestion, the template state of play, the ledger, decision detection, the recap and the take-back plan are pure TypeScript in `src/core` with no Forge imports, and 251 unit tests. We kept judgement that can be explained (why is this high risk?) out of the model and used Rovo only for the writing.
- **Forge layer.** Resolvers, Rovo action functions, Jira event triggers and an hourly scheduled trigger, Jira and Confluence REST calls, and Forge storage behind a small `Store` interface so the same code runs against an in-memory store in tests.
- **Custom UI.** React and Vite with Atlassian design tokens, three tabs and an issue panel in one bundle, light and dark.
- **Rovo.** A `rovo:agent` with seven actions, and a reusable `rovo:skill`. The agent writes the state of play and saves it into Baton's own draft with one narrow action, and answers cover and return questions from the read actions.
- **MCP.** A `rovo:mcp` server exposes the six read-only tools, with an open-source `skill.md` so a third-party agent knows when to call each.
- **Safety.** Writes to Jira and Confluence run as the signed-in user and only after a confirm dialog. Partial failures are reported item by item with a retry.
- **Data.** Everything stays in Forge storage. No outside service, no external network access, no Forge LLM calls.

## Challenges we ran into

- **Handover is mostly judgement.** Listing a person's tickets is easy. Deciding which three of forty matter, and saying why, is the work. We made every risk point carry a reason string and kept the ranking deterministic, so the user can see and trust it.
- **Showing acts 2 and 3 to a judge who cannot wait two weeks.** We added one-click demo data and a "Simulate the time away (demo)" button that makes the comments, closure and hand-back a real fortnight would. Demo comments are labelled "Demo:" and say who they are on behalf of, so nothing pretends to be a real colleague.
- **Platform edges.** Pending approvals cannot be handed over through the API, so Baton lists them under "Decide before you go" instead of pretending. Jira events can arrive late or be filtered, so the recap re-reads Jira directly and uses the ledger to fill in who did what. [VERIFY: confirm the live test's findings on event filtering and consent for apps that use both Jira and Confluence]
- **Demo data on a real site.** Our first live run showed that the demo site's "colleagues" were service accounts. We filter bot accounts out and tested the fix on the live site.

## Accomplishments that we're proud of

- A handover that continues after the person has left: the part most existing tools leave out.
- Every ranking is explainable, and the whole app works without Rovo.
- One app that is a Jira page, an issue panel, a Rovo agent, a reusable skill and an MCP server, all backed by the same tested core.
- A judge can go from install link to a finished handover and recap in under 3 minutes on an empty site, without waiting for dates. [VERIFY: timed run]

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

- **The agent does real work in the product.** In "Write it with Rovo", the agent calls `get-handover-draft`, writes a three-line state of play for each item from the returned facts, and calls `save-state-of-play`. The cards in the Baton UI update as the lines arrive. It is not a chat wrapper: it is a step in a workflow that ends with the owner's confirmation. [VERIFY: end to end on the live site]
- **It serves three people.** The owner (writing the handover), the cover (`get-issue-brief`, `changes-since`, `get-handover`) and the owner again on return (`get-recap`, `whats-waiting-on-me`).
- **Actions are narrow and safe.** Six actions only read. One action writes, and only into Baton's own draft in Forge storage. Nothing in Jira or Confluence changes from the agent; those writes happen from Baton's UI after a confirm dialog. The agent identifies the caller from the invocation context, not from an input.
- **Reusable by other agents.** The `baton-handover` `rovo:skill` bundles the seven actions with instructions, so another Rovo agent can add handover and catch-up behaviour by using the skill. The skill's source is `skills/handover/SKILL.md` in the repository.
- **Grounded.** The prompt (`prompts/agent.md`) tells the agent to use only facts that actions return and to say "not recorded" when a fact is missing.

### Best app with Atlassian MCP

Baton exposes a `rovo:mcp` server named Baton with six read-only tools: `get-handover`, `whats-waiting-on-me`, `get-issue-brief`, `changes-since`, `get-recap` and `get-handover-draft`.

- **Useful from outside Atlassian.** A person can ask Claude Code "What is waiting on me?" or "What do I need to know about PAY-12?" and get Baton's answer from the terminal. The tools act as the signed-in user and return only what that user can see.
- **Connect in one command.** `claude mcp add --transport http baton https://mcp.atlassian.com/forge/d6057963-94ba-4612-87e2-4b8c3ff3a1c5`. A site admin enables the tools in Atlassian Administration. [VERIFY: admin path and a working call from Claude Code]
- **An open-source skill.md for third-party agents.** `docs/mcp-skill.md` (MIT) tells any agent which tool to call for which question and how to present the answer: use only returned facts, cite issue keys, put what is waiting on the person first. It also explains the one known consent quirk and its workaround.
- **Writes stay with the owner.** Passing the baton, taking work back and saving the state of play are not exposed over MCP, because they need the owner to confirm in Baton.

## Testing instructions field
See `docs/JUDGE-INSTRUCTIONS.md`. Short version: install (Jira, then Confluence), open Apps > Baton, Demo data > Load, Hand over tab > fill dates and cover > Gather > Write it with Rovo > Pass the baton, then Simulate the time away (demo), Welcome back > I'm back > Take my work back. Requires an Atlassian Cloud site with Jira and Confluence; Rovo for the agent steps (templates are used without it).
