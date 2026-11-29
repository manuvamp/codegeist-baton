# Baton

**Out-of-office apps reassign your tickets. Baton hands over your work.**

Baton is an Atlassian Forge app for Jira and Confluence, built for Codegeist 2026 (category: Apps for Business Teams; bonus prizes: Best Agents, Best app with Atlassian MCP). It covers the whole time a person is away: the handover before they go, a ledger and an agent for the person covering while they are out, and a "while you were out" letter with one-click take-back when they return.

The screenshots below are captures of the live app on the demo site (`docs/screens/live/`). Timings quoted in this file were measured there.

## The problem

Everyone has inherited ten tickets with no context. When someone goes on leave or changes role, their work is either reassigned in bulk with a canned comment, or left in their name and forgotten. The cover person does not know which item is about to bite, who asked a question that is still unanswered, or what was already promised. The person who left comes back to a full inbox and no account of what was decided without them.

Existing out-of-office tools move the tickets. They do not explain them, and they stop once the tickets have moved.

## What Baton does: three acts

### Act 1. Before you go

You enter the reason (leave, role change, leaving), your dates, a default cover and an optional note. Baton gathers your work from Jira and Confluence, ranks it by risk with a reason for every point, and suggests a cover person for each item (for example "Was assignee until Nov 28" or "Commented 3 times"). Rovo writes a three-line state of play for each item: where it stands, what it is waiting on, the next step. You edit anything, review a preview, and press **Pass the baton**.

What gets gathered:

- Jira issues assigned to you that are not done.
- Issues where someone is waiting on you (a question or a mention you have not answered), and issues due while you are away.
- If your site uses Jira Service Management approvals: your pending approvals. These cannot be handed over through the API, so Baton lists them under "Decide before you go" with a link. (The demo site has no approvals, so this part has not been seen live.)
- Confluence pages you own that have open comments or recent edits by others, and Confluence tasks assigned to you.

When you confirm, Baton shows exactly what will happen (counts per action) and then, as you:

- creates a Confluence handover page in the space you pick, which mentions the cover once at the top;
- comments on each handed-over issue with the three lines and the page link;
- assigns each issue to the cover (and adds you as a watcher), or only adds the cover as a watcher, per item;
- comments on handed-over pages that you choose to comment on.

Partial failures are shown item by item, with a retry for the ones that failed. Jira's own assignment notifications still fire. Without Confluence, or with no space you can create pages in, the pass still runs every Jira step and shows the page step as skipped.

Measured on the demo site: gathering 9 items took 2.4 s; the pass (1 page, 8 issues, 8 comments, 8 assignments, 8 watchers, 1 page comment) took 6.1 s.

![Gathered work, ranked by risk, with the cover suggestions](docs/screens/live/01-handover-gathered.png)
![Rovo has written the state of play: every card says "Written by Rovo"](docs/screens/live/03-written-by-rovo.png)
![The baton has been passed](docs/screens/live/06-success.png)

More captures: the Rovo confirm card (`02-rovo-writing-confirm-card.png`), the page preview (`04-preview-page.png`), the pass confirm dialog (`05-pass-confirm.png`) and the Confluence handover page (`07-confluence-handover-page.png`), all in `docs/screens/live/`.

### Act 2. While you are out

Baton records what happens to the handed-over work: status changes, comments (and whether they mention you), reassignments, due date and priority changes. The person covering sees one block per handover on the **Covering** tab: "You are covering 6 things for Manu until Jan 4. Two need you this week." Each item shows its state of play and the ledger since the handover. On the issue itself, a **Baton handover** panel (open it from the **Apps** button in the issue view) shows who handed it to whom, the three lines and the ledger, with a button to ask Baton about that issue in Rovo.

How the ledger is filled, as checked live: when a person changes a handed-over issue in Jira (the cover, a teammate, the owner by hand), the event reaches Baton's trigger within a few seconds. Changes Baton makes itself are dropped by the platform's own filter (`ignoreSelf`) before the trigger runs, so they never arrive. That is why the demo button **Simulate the time away (demo)** records its own ledger entries, and why the recap does not depend on the trigger: it reads Jira directly.

Not seen live: the Covering tab as a second person. Only the owner's account was available, so the cover's view is covered by unit tests and by the issue panel, which renders the same ledger.

![The Baton handover panel on an issue](docs/screens/live/08-issue-panel-and-comment.png)
![Ask Baton about this issue: the agent answers from the handover and the ledger](docs/screens/live/09-ask-baton-issue-brief.png)

### Act 3. When you are back

The **Welcome back** tab reads like a letter. It re-reads Jira directly, so it is correct even if an event was missed, and groups what happened: waiting on you, came back to you, decided (with the sentence quoted and who said it), closed, still with your cover, quiet. **Catch me up with Rovo** gives the same recap in chat. **Take my work back** shows a plan first: items Baton assigned to the cover go back to you with a short thanks comment; items someone reassigned elsewhere are left alone and listed; watch-only items stay as they are. Then the handover is marked returned, and the Confluence page gets a "Returned on" line.

Measured on the demo site: the recap took 1.4 s to 2.5 s.

![Welcome back, the letter](docs/screens/live/10-welcome-back-recap.png)
![Take my work back: the plan, before anything moves](docs/screens/live/11-take-back-plan.png)
![Taken back](docs/screens/live/12-take-back-result.png)

## How Rovo is used

- **The agent writes the state of play.** **Write it with Rovo** saves your draft and opens Rovo chat with the Baton agent and a prepared prompt ("Write the state of play for my handover ..."). The agent calls `get-handover-draft`, writes three lines per item from the facts it returns, then Rovo shows a "Please review" confirm card for the save (`save-state-of-play`). You click **Confirm selected**; the cards in Baton then switch to "Written by Rovo". On the demo site this took about 40 s from the click to the cards, including the confirm click. You can edit every line before passing.
- **It works without Rovo.** Every step that Rovo does has a deterministic template fallback. If Rovo is not enabled on the site, the template state of play is used and the "Write it with Rovo" button is replaced by a note. [VERIFY-NO-ROVO: this path is not yet verified on a live site without Rovo; a clean free test site is being created to check it.]
- **The same agent catches you up and briefs your cover.** "Ask Baton about this issue" opens Rovo with "What do I need to know about MP-16?" and the agent answers from `get-issue-brief`. "Catch me up with Rovo" answers from `get-recap`. Both were checked live.
- **Rovo only reads, plus one narrow write.** Agent actions read Jira and Confluence data through Baton. The single write action saves the state of play into Baton's own draft in Forge storage, after the confirm card. It cannot change Jira or Confluence. Changes to Jira and Confluence happen only from Baton's own screens, after you confirm.
- **No Forge LLM calls.** Baton does not use `@forge/llm`. Rovo does the writing.

The agent prompt is in `prompts/agent.md`. The reusable skill is in `skills/handover/SKILL.md` (`rovo:skill`), so other Rovo agents can use Baton's tools.

## MCP tools

Baton exposes a `rovo:mcp` server, so an MCP client can use these read-only tools as the signed-in user:

| Tool | What it returns |
|---|---|
| `get-handover` | The caller's draft or active handover, and handovers they are covering |
| `whats-waiting-on-me` | Issues where someone is waiting on you, and pending approvals |
| `get-issue-brief` | Who handed an issue to whom, the three lines, what changed since, the last 5 comments |
| `changes-since` | What happened to handed-over work since a date |
| `get-recap` | The "while you were out" recap |
| `get-handover-draft` | A draft handover item by item |

Passing the baton, taking work back and saving the state of play are not exposed over MCP. They need the owner's confirmation in Baton.

**What was verified.** An outside MCP client built on the official MCP TypeScript SDK connected to the production endpoint with OAuth 2.1 (dynamic client registration, PKCE), listed all six tools by the names above, and got real answers from `get-handover`, `whats-waiting-on-me` and `get-issue-brief`. The other three tools were listed but not called. Claude Code itself was not run against it.

**Permissions wording.** Atlassian's consent screen for any MCP client lists "Read, Write and Search" permissions for Baton. That is Atlassian's generic wording. Every Baton MCP tool is a read-only GET action.

**Connect an MCP client**

1. A site admin turns the tools on: admin.atlassian.com > Apps > Sites > your site > Connected apps > Installed apps > Baton > View app details > Tools > "Expose tools to MCP-compatible apps" > Enable tools.
2. Add the server to any MCP client that supports remote servers with OAuth. For Claude Code, the suggested command is:

```
claude mcp add --transport http baton https://mcp.atlassian.com/forge/d6057963-94ba-4612-87e2-4b8c3ff3a1c5
```

3. In Claude Code, run `/mcp`, choose baton, sign in, and pick the site where Baton is installed. (This exact Claude Code flow has not been run by us; the SDK client above used the same URL.)

Endpoint: `https://mcp.atlassian.com/forge/d6057963-94ba-4612-87e2-4b8c3ff3a1c5`

A skill file that tells a third-party agent when to call each tool and how to present the answer is in [`docs/mcp-skill.md`](docs/mcp-skill.md) (MIT). For Claude Code, copy it to `~/.claude/skills/baton-handover/SKILL.md`.

## Architecture

```
Custom UI (React, Vite, Atlassian tokens)  --invoke-->  Forge resolvers  -->  Jira / Confluence REST (as the user)
Rovo agent + actions + skill  ------------------------>  action functions  -->  src/core (pure logic)
rovo:mcp (read-only tools)  -------------------------->  the same actions
Jira event triggers (updated, commented, assigned)  -->  ledger in Forge storage
Hourly scheduled trigger  ---------------------------->  marks handovers "due back"
```

- **`src/core/`**: gathering, risk ranking, cover suggestion, the template state of play, the ledger, decision detection, the recap and the take-back plan. Pure TypeScript with no Forge imports, covered by 268 unit tests (`npm test`). Every risk point carries a reason string. Because the logic is deterministic, the same input always gives the same ranking, and Rovo is used only for the part that needs writing.
- **`src/forge/`**: the Forge layer. Resolvers, Rovo action functions, event triggers, Jira and Confluence REST calls, and the Forge storage adapter behind a small `Store` interface.
- **`static/app/`**: the Custom UI. Three tabs (Hand over, Covering, Welcome back) and the issue panel share one bundle. Light and dark themes work.
- **`manifest.yml`**: `jira:globalPage`, `jira:issuePanel`, `rovo:agent`, `action` (7), `rovo:skill`, `rovo:mcp`, `trigger`, `scheduledTrigger`.

Writes to Jira and Confluence run as the signed-in user (`asUser`) and only after a confirm dialog that lists what will change.

**The ledger and the recap.** The trigger listens to Jira events with `ignoreSelf: true`. Live logs showed that this drops every change the app makes itself, whether it uses the app's identity or acts for the user, so the pass and the demo simulation never reach the trigger. Changes people make in Jira arrive in about 2 seconds. Baton therefore does not rely on the trigger for the recap: the recap reads Jira directly (current state, changelog and comments since the handover) and uses the ledger to fill in actor names. The demo simulation writes its own ledger entries, and readers de-duplicate against any event copy.

## Permissions and privacy

- **Owner-only changes.** Only the owner can edit a draft, pass the baton, take work back or run the demo simulation. Nobody else sees a draft.
- **Covers see only their items.** The default cover sees every included item; a cover for particular items sees only those; anyone else sees nothing. The same rule applies to the Covering tab, the issue panel, the ledger, `changes-since` and `get-issue-brief`.
- **Restricted comments are never stored as text.** A comment restricted to a role or group, or a Jira Service Management internal note, is recorded as "a comment" with no excerpt.
- **Demo data can only be removed by the person who loaded it.**
- **As the signed-in user.** Jira and Confluence calls run as the user, so Baton can read only what that user can read. The caller of a Rovo action or MCP tool comes from the invocation context, never from an input.
- **No outside services.** The manifest declares no external network access and Baton makes no Forge LLM calls. Data (handover drafts, state of play, the ledger, settings, Atlassian account IDs) stays in Forge storage on Atlassian's infrastructure. The only text a model sees is what Rovo, Atlassian's own agent runtime, reads when you ask it to write or catch you up.

Full policy: [`PRIVACY.md`](PRIVACY.md).

## Install (for judges)

Install link (Jira and Confluence in one install):

https://developer.atlassian.com/console/install/d6057963-94ba-4612-87e2-4b8c3ff3a1c5?signature=AYABeAYud98uFix7Mo08f23uGuwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBa0zIKcpcwUGpWN4VN1fXsgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDCmrmRBvDOBxqJAJTAIBEIA71qho98bt9oRrKDtG%2FAzDzK2pL0K%2F51tu3D3UCey6bPA9kp1WS%2BsX9SmuvkIGv9leccsv9MkI3Jyvac0AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFWV2eLh5SUQLUhcovxtlrcAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMKzt9P1%2BWcspuzUauAgEQgDvRKLaxf9a3z%2F%2BqJ%2BS2YTRCNTuOTdk6zMDu%2B3v%2BTZH6lwXFxpUu5xVcZ7mAYfRzC066eSbLMvWt4T4ELQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAdYivem%2BczY7B%2BHQnhHFKdsAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAw60VKU%2FDsz7YQHlzcCARCAO4nv7l7Lk5jgyX4mNdxaNOk9qRon5MxVCAuwk%2F0pSD8zwWDeyZh%2BvRlWqB%2B9WF%2BqnEyrBYc7G1wFhy6BAgAAAAAMAAAQAAAAAAAAAAAAAAAAAGSM2WoWQ5UbuuKBemv5C5%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKNAQsdb1E5FB1TFnEwfKtC7W7TLY5g3SJ5%2BWgsQ%2FsM8KfTtGT53tbljOMZspbqslEYV81qsagOeU2h%2BqSYoSJxRsY%3D&product=jira&product=confluence

Step-by-step instructions, with Demo data so you can try all three acts on an empty site: [`docs/JUDGE-INSTRUCTIONS.md`](docs/JUDGE-INSTRUCTIONS.md). The waiting time of the app's own steps on the demo site adds up to about 70 seconds (demo data load 14-21 s, gather 2.4 s, Rovo about 40 s, pass 6.1 s, simulate about 4 s, recap 1.4 s); reading and clicking come on top.

Requires an Atlassian Cloud site with Jira. Confluence is needed for the handover page (without it, that one step is skipped). Rovo needs to be enabled for the agent steps; without it Baton uses templates [VERIFY-NO-ROVO: not yet verified live].

## Development

```
npm install
npm --prefix static/app install
npm test                  # unit tests (vitest), 268 at the time of writing
npm run typecheck
npm run build:ui          # builds the Custom UI into static/app/dist
forge lint
forge deploy
forge install
```

`npm --prefix static/app run dev` runs the UI in a browser against a mock backend (`static/app/src/mock`) for UI work. The older mock-backend screenshots are in `docs/screens/`; the README uses the live captures in `docs/screens/live/`.

Design notes: [`docs/DESIGN.md`](docs/DESIGN.md). Live test record: [`docs/live-test-log.md`](docs/live-test-log.md). MCP check: [`docs/mcp-check.md`](docs/mcp-check.md).

## What Baton does not do

It does not post to Slack or email, sync calendars or HR systems, delegate Jira Service Management approvals (it only lists them), read Bitbucket, or reassign anything without a click from the owner.

## License

MIT
