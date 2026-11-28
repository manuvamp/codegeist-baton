# Baton

**Out-of-office apps reassign your tickets. Baton hands over your work.**

Baton is an Atlassian Forge app for Jira and Confluence, built for Codegeist 2026 (category: Apps for Business Teams; bonus prizes: Best Agents, Best app with Atlassian MCP). It covers the whole time a person is away: the handover before they go, a ledger and an agent for the person covering while they are out, and a "while you were out" letter with one-click take-back when they return.

<!-- [VERIFY] Screenshots below come from the mock backend (docs/screens). Replace with captures of the live app (docs/screens/live) before submission. -->

## The problem

Everyone has inherited ten tickets with no context. When someone goes on leave or changes role, their work is either reassigned in bulk with a canned comment, or left in their name and forgotten. The cover person does not know which item is about to bite, who asked a question that is still unanswered, or what was already promised. The person who left comes back to a full inbox and no account of what was decided without them.

Existing out-of-office tools move the tickets. They do not explain them, and they stop once the tickets have moved.

## What Baton does: three acts

### Act 1. Before you go

You enter the reason (leave, role change, leaving), your dates, a default cover and an optional note. Baton gathers your work from Jira and Confluence, ranks it by risk with a reason for every point, and suggests a cover person for each item (for example "Was assignee until Oct 4" or "Commented 3 times"). Rovo writes a three-line state of play for each item: where it stands, what it is waiting on, the next step. You edit anything, review a preview, and press **Pass the baton**.

What gets gathered:

- Jira issues assigned to you that are not done.
- Issues where someone is waiting on you (a question or a mention you have not answered), and issues due while you are away.
- Pending Jira Service Management approvals. These cannot be handed over through the API, so Baton lists them under "Decide before you go" with a link.
- Confluence pages you own that have open comments or recent edits by others, and Confluence tasks assigned to you.

When you confirm, Baton shows exactly what will happen (counts per action) and then, as you:

- creates a Confluence handover page in the space you pick, which mentions the cover once at the top;
- comments on each handed-over issue with the three lines and the page link;
- assigns each issue to the cover (and adds you as a watcher), or only adds the cover as a watcher, per item;
- comments on handed-over pages that you choose to comment on.

Partial failures are shown item by item, with a retry for the ones that failed. Jira's own assignment notifications still fire.

![The handover form](docs/screens/0-handover-form-light.png)
![Gathered work ranked by risk, with Rovo writing the state of play](docs/screens/1b-written-by-rovo-light.png)
![The baton has been passed](docs/screens/3-success-light.png)

### Act 2. While you are out

Baton records what happens to the handed-over work: status changes, comments (and whether they mention you), reassignments, due date and priority changes. The person covering sees one block per handover on the **Covering** tab: "You are covering 6 things for Manu until Jan 4. Two need you this week." Each item shows its state of play and the ledger since the handover. On the issue itself, a **Baton handover** panel shows who handed it to whom, the three lines and the ledger, with a button to ask Baton about that issue in Rovo.

![Covering tab](docs/screens/4-covering-light.png)
![Issue panel](docs/screens/6-issue-panel-light.png)

### Act 3. When you are back

The **Welcome back** tab reads like a letter. It re-reads Jira directly, so it is correct even if an event was missed, and groups what happened: waiting on you, came back to you, decided (with the sentence quoted and who said it), closed, still with your cover, quiet. **Catch me up with Rovo** gives the same recap in chat. **Take my work back** shows a plan first: items Baton assigned to the cover go back to you with a short thanks comment; items someone reassigned elsewhere are left alone and listed; watch-only items stay as they are. Then the handover is marked returned, and the Confluence page gets a "Returned on" line.

![Welcome back](docs/screens/5-welcome-back-light.png)
![Take my work back, confirm](docs/screens/5b-take-back-confirm-light.png)

## How Rovo is used

- **The agent writes the state of play.** "Write it with Rovo" saves your draft and opens the Baton agent in Rovo chat with the prompt "Write the state of play for my handover". The agent calls `get-handover-draft`, writes three lines per item from the facts it returns, and calls `save-state-of-play`. The cards in Baton update as the lines arrive and are marked "Written by Rovo". You can edit every line before passing.
- **It works without Rovo.** Every step that Rovo does has a deterministic template fallback. If Rovo is not enabled on the site, Baton says so and writes each state of play from a template (status, last activity, due date, the main blocker, one next step). The app is complete either way. <!-- [VERIFY] fallback path tested with Rovo off -->
- **The same agent catches you up and briefs your cover.** Questions like "What do I need to know about PAY-12?" and "Catch me up on my handover" use the read actions below.
- **Rovo only reads, plus one narrow write.** Agent actions read Jira and Confluence data through Baton. The single write action saves the state of play into Baton's own draft in Forge storage. It cannot change Jira or Confluence. Changes to Jira and Confluence happen only from Baton's own screens, after you confirm.
- **No Forge LLM calls.** Baton does not use `@forge/llm`. Rovo does the writing.

The agent prompt is in `prompts/agent.md`. The reusable skill is in `skills/handover/SKILL.md` (`rovo:skill`), so other Rovo agents can use Baton's tools.

## MCP tools

Baton exposes a `rovo:mcp` server, so any MCP client can use these read-only tools as the signed-in user:

| Tool | What it returns |
|---|---|
| `get-handover` | The caller's draft or active handover, and handovers they are covering |
| `whats-waiting-on-me` | Issues where someone is waiting on you, and pending approvals |
| `get-issue-brief` | Who handed an issue to whom, the three lines, what changed since, the last 5 comments |
| `changes-since` | What happened to handed-over work since a date |
| `get-recap` | The "while you were out" recap |
| `get-handover-draft` | A draft handover item by item |

Passing the baton, taking work back and saving the state of play are not exposed over MCP. They need the owner's confirmation in Baton.

**Connect Claude Code**

1. A site admin turns the tools on: Atlassian Administration > Apps > Sites > your site > Connected apps > Baton > Tools. <!-- [VERIFY] exact admin path and that tools appear after install -->
2. Add the server:

```
claude mcp add --transport http baton https://mcp.atlassian.com/forge/d6057963-94ba-4612-87e2-4b8c3ff3a1c5
```

3. Run `/mcp` in Claude Code, sign in, and choose the site where Baton is installed. <!-- [VERIFY] works end to end from Claude Code -->

A skill file that tells a third-party agent when to call each tool and how to present the answer is in [`docs/mcp-skill.md`](docs/mcp-skill.md) (MIT). Copy it to `~/.claude/skills/baton-handover/SKILL.md` for Claude Code.

## Architecture

```
Custom UI (React, Vite, Atlassian tokens)  --invoke-->  Forge resolvers  -->  Jira / Confluence REST (as the user)
Rovo agent + actions + skill  ------------------------>  action functions  -->  src/core (pure logic)
rovo:mcp (read-only tools)  -------------------------->  the same actions
Jira event triggers (updated, commented, assigned)  -->  ledger in Forge storage
Hourly scheduled trigger  ---------------------------->  marks handovers "due back"
```

- **`src/core/`**: gathering, risk ranking, cover suggestion, the template state of play, the ledger, decision detection, the recap and the take-back plan. Pure TypeScript with no Forge imports, covered by 251 unit tests (`npm test`). Every risk point carries a reason string. Because the logic is deterministic, the same input always gives the same ranking, and Rovo is used only for the part that needs writing.
- **`src/forge/`**: the Forge layer. Resolvers, Rovo action functions, event triggers, Jira and Confluence REST calls, and the Forge storage adapter behind a small `Store` interface.
- **`static/app/`**: the Custom UI. Three tabs (Hand over, Covering, Welcome back) and the issue panel share one bundle. Light and dark themes work.
- **`manifest.yml`**: `jira:globalPage`, `jira:issuePanel`, `rovo:agent`, `action` (7), `rovo:skill`, `rovo:mcp`, `trigger`, `scheduledTrigger`.

Writes to Jira and Confluence run as the signed-in user (`asUser`) and only after a confirm dialog that lists what will change.

## Your data stays inside Atlassian

Baton keeps its data (handover drafts, state of play, the ledger, settings) in Forge storage on Atlassian's infrastructure. It calls no outside service, declares no external network access, and makes no Forge LLM calls. The only text a model sees is what Rovo, Atlassian's own agent runtime, reads when you ask it to write or catch you up. <!-- [VERIFY] manifest has no permissions.external at submission -->

## Install (for judges)

Install link: `<INSTALL_LINK>`

Step-by-step instructions, with Demo data so you can try all three acts in under 3 minutes on an empty site: [`docs/JUDGE-INSTRUCTIONS.md`](docs/JUDGE-INSTRUCTIONS.md).

Requires an Atlassian Cloud site with Jira and Confluence. Rovo needs to be enabled for the agent steps; without it Baton uses templates.

## Development

```
npm install
npm --prefix static/app install
npm test                  # unit tests (vitest)
npm run typecheck
npm run build:ui          # builds the Custom UI into static/app/dist
forge lint
forge deploy
forge install
```

`npm --prefix static/app run dev` runs the UI in a browser against a mock backend (`static/app/src/mock`) for UI work.

Design notes: [`docs/DESIGN.md`](docs/DESIGN.md).

## What Baton does not do

It does not post to Slack or email, sync calendars or HR systems, delegate Jira Service Management approvals, read Bitbucket, or reassign anything without a click from the owner.

## License

MIT
