# Baton

**Out-of-office apps reassign your tickets. Baton hands over your work.**

Baton is an Atlassian Forge app for Jira and Confluence, built for Codegeist 2026 (category: Apps for Business Teams; bonus prizes: Best Agents, Best app with Atlassian MCP). It covers the whole time a person is away: the handover before they go, a ledger and an agent for the person covering while they are out, and a "while you were out" letter with one-click take-back when they return.

**Demo video (4:18):** https://youtu.be/n6NhG0UY1AU

[![Baton demo video: the gathered handover, ranked by risk, with a suggested cover for each item](docs/screens/live2/04-gathered.png)](https://youtu.be/n6NhG0UY1AU)

**Try it:** [install link](#install-for-judges) (Jira and Confluence in one install) and [step-by-step judge instructions](docs/JUDGE-INSTRUCTIONS.md). Source: https://github.com/manuvamp/codegeist-baton (MIT).

**Works on sites without Confluence or Rovo.** Baton was tested on the Forge demo site (Jira, Confluence and Rovo) and on a clean Jira-only site with no Confluence, no Rovo and one user. All three acts were completed on the Jira-only site. What changes there is listed under [Without Confluence, Rovo or a second user](#without-confluence-rovo-or-a-second-user).

The screenshots below are captures of the live app on the demo site (`docs/screens/live2/`, the production install, plus a few from the first live run in `docs/screens/live/`, which show a "Dev" label in the Jira sidebar because that run used the development install of the same app). Timings quoted in this file were measured there. Some captures show Rovo's chat panel open beside the app.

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

![Gathered work, ranked by risk, with the cover suggestions](docs/screens/live2/04-gathered.png)
![Rovo has written the state of play: every card says "Written by Rovo"](docs/screens/live/03-written-by-rovo.png)
![The baton has been passed](docs/screens/live/06-success.png)
![The Confluence handover page](docs/screens/live2/11-confluence-page.png)

More captures: the Rovo confirm card (`live2/06-rovo-confirm-card.png`), the page preview (`live2/08-preview-page.png`), the pass confirm dialog (`live2/09-pass-confirm.png`) and the Confluence tables (`live2/12-confluence-tables.png`), all in `docs/screens/`. In the second live run on the production install, the agent saved 8 of 9 items on the first try because it mis-wrote the Confluence page's id; the id handling was made more robust afterwards (`docs/live-test-2.md`, problem P1), and in the filmed run that followed, all 9 cards were written by Rovo. The Rovo chat panel in some `live2` captures shows that earlier reply.

### Act 2. While you are out

Baton records what happens to the handed-over work: status changes, comments (and whether they mention you), reassignments, due date and priority changes. The person covering sees one block per handover on the **Covering** tab: for example "You are covering 4 things for Manu until Dec 14. 2 need you this week." Each item shows its state of play and the ledger since the handover. On the issue itself, a **Baton handover** panel (open it from the **Apps** button in the issue view) shows who handed it to whom, the three lines and the ledger, with a button to ask Baton about that issue in Rovo.

How the ledger is filled, as checked live: when a person changes a handed-over issue in Jira (the cover, a teammate, the owner by hand), the event reaches Baton's trigger within a few seconds. Changes Baton makes itself are dropped by the platform's own filter (`ignoreSelf`) before the trigger runs, so they never arrive. That is why the demo button **Simulate the time away (demo)** records its own ledger entries, and why the recap does not depend on the trigger: it reads Jira directly.

Not checked live or filmed: the Covering tab as a second user. Only the owner's account was available (the owner sees an empty state there, `docs/screens/live2/16-covering-tab.png`). The cover-side screens are covered by unit tests, and the issue panel, which renders the same ledger, was checked live.

![The Baton handover panel on an issue](docs/screens/live2/14-issue-panel.png)
![Ask Baton about this issue: the agent answers from the handover and the ledger](docs/screens/live2/15-ask-baton.png)

### Act 3. When you are back

The **Welcome back** tab reads like a letter. It re-reads Jira directly, so it is correct even if an event was missed, and groups what happened: waiting on you, came back to you, decided (with the sentence quoted and who said it), closed, still with your cover, quiet. **Catch me up with Rovo** gives the same recap in chat. **Take my work back** shows a plan first: items Baton assigned to the cover go back to you with a short thanks comment; items someone reassigned elsewhere are left alone and listed; watch-only items stay as they are. Then the handover is marked returned, and the Confluence page gets a "Returned on" line.

Measured on the demo site: the recap took 1.4 s to 2.5 s.

![Welcome back, the letter, with "Catch me up with Rovo" answering in chat beside it](docs/screens/live2/19-catch-me-up.png)
![Take my work back: the plan, before anything moves](docs/screens/live2/20-take-back-plan.png)
![Taken back](docs/screens/live2/21-take-back-result.png)

## How Rovo is used

- **The agent writes the state of play.** **Write it with Rovo** saves your draft and opens Rovo chat with the Baton agent and a prepared prompt ("Write the state of play for my handover ..."). The agent calls `get-handover-draft`, writes three lines per item from the facts it returns, then Rovo shows a "Please review" confirm card for the save (`save-state-of-play`). You click **Confirm selected**; the cards in Baton then switch to "Written by Rovo". On the demo site this took about 40 s from the click to the cards, including the confirm click. You can edit every line before passing.
- **It works without Rovo.** Every step that Rovo does has a deterministic template fallback. If Rovo is not enabled on the site, each state of play is written from a template and tagged "Template", the "Write it with Rovo" button is replaced by a note, and the other Rovo buttons are hidden. We ran all three acts on a clean Jira-only site with no Rovo (`docs/judge-run-2.md`). That run found wording problems on the no-Rovo and no-Confluence paths; they were fixed afterwards and are covered by unit tests, and we re-ran the clean site after the fixes on Nov 30: all three acts completed (`docs/judge-run-3.md`).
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

**What was verified.** An outside MCP client built on the official MCP TypeScript SDK connected to the production endpoint with OAuth 2.1 (dynamic client registration, PKCE), listed all six tools by the names above, and called `get-handover`, `whats-waiting-on-me` and `get-issue-brief`. On the production site at that moment there was no handover and no demo data, so those answers were the honest empty ones ("You have no handover and are not covering anyone", "Nothing is waiting on you right now", "Baton has no handover for MP-26, and you cannot see that issue"). An earlier run against the development install returned four real waiting-on-you issues and a real issue brief. The other three tools were listed but not called. The demo video shows this client's output. Claude Code itself was not run against the endpoint. Details: [`docs/mcp-check.md`](docs/mcp-check.md).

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

- **`src/core/`**: gathering, risk ranking, cover suggestion, the template state of play, the ledger, decision detection, the recap and the take-back plan. Pure TypeScript with no Forge imports, covered by 303 unit tests (`npm test`). Every risk point carries a reason string. Because the logic is deterministic, the same input always gives the same ranking, and Rovo is used only for the part that needs writing.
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

Step-by-step instructions, with Demo data so you can try all three acts on an empty site: [`docs/JUDGE-INSTRUCTIONS.md`](docs/JUDGE-INSTRUCTIONS.md).

**Time.** The app's own waiting adds up to roughly 1 to 1.5 minutes on the demo site with Rovo (demo data load about 20-30 s, gather 2-4 s, Rovo about 40 s, pass 6-7 s, simulate 3-5 s, recap 1-2 s), and about 50 seconds on a Jira-only site without Rovo. Reading and clicking come on top. A tester following the instructions on the clean Jira-only site estimated about 6 to 7 minutes of real use from opening Baton to the Welcome back recap. That is an estimate: the run itself took about 12.5 minutes, about 6 of them lost to the tester's browser automation, and nobody timed it with a stopwatch.

**Tested on.** The Forge demo site (Jira, Confluence and Rovo) and a clean Jira-only site. A clean site that has Confluence but no demo data was not tested separately.

Requires an Atlassian Cloud site with Jira. Confluence is needed for the handover page (without it, that one step is skipped). Rovo needs to be enabled for the agent steps; without it Baton uses templates.

### Without Confluence, Rovo or a second user

All three acts were completed on a clean Jira-only site with no Rovo and one user (`docs/judge-run-2.md`). What changes there:

- **No Confluence:** no handover page and no page link. The pass dialog says "Skipped: Confluence is not available", and the success screen says the page was skipped because the site has no Confluence. Every Jira step still runs.
- **No Rovo:** every state of play comes from a template and is tagged "Template". "Write it with Rovo", "Catch me up with Rovo" and "Ask Baton about this issue" are replaced by a note or not shown. The recap, the ledger and the take-back work the same.
- **No other user (so no cover):** nothing is reassigned. Baton still comments on each issue and records the state of play. "Simulate the time away (demo)" skips the hand-back change, the recap has no "Came back to you" section, and "Take my work back" becomes "Mark handover as returned".

The first clean-site run found problems on these paths (a skipped Confluence step shown as a failed step, "someone" printed in place of a name, silent buttons). They were fixed afterwards (`git log`, commit "Degraded paths read as intentional") and are covered by unit tests. The clean site was re-run after the fixes on Nov 30: all three acts completed (`docs/judge-run-3.md`).

## Development

```
npm install
npm --prefix static/app install
npm test                  # unit tests (vitest), 303 passing at the time of writing
npm run typecheck
npm run build:ui          # builds the Custom UI into static/app/dist
forge lint
forge deploy
forge install
```

`npm --prefix static/app run dev` runs the UI in a browser against a mock backend (`static/app/src/mock`) for UI work. The older mock-backend screenshots are in `docs/screens/`; the README uses the live captures in `docs/screens/live/` and `docs/screens/live2/`.

Design notes: [`docs/DESIGN.md`](docs/DESIGN.md). Live test records: [`docs/live-test-log.md`](docs/live-test-log.md) and [`docs/live-test-2.md`](docs/live-test-2.md). Clean-site judge runs: [`docs/judge-run-2.md`](docs/judge-run-2.md). MCP check: [`docs/mcp-check.md`](docs/mcp-check.md). Demo video source and notes: [`video/README.md`](video/README.md).

## What Baton does not do

It does not post to Slack or email, sync calendars or HR systems, delegate Jira Service Management approvals (it only lists them), read Bitbucket, or reassign anything without a click from the owner.

## License

MIT
