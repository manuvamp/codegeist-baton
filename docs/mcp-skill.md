---
name: baton-handover
description: Use Baton (an Atlassian Forge app) from any MCP client to see what is waiting on you, brief yourself on handed-over Jira issues, follow what changed while someone is away, and get a "while you were out" recap. Use when the user mentions a handover, covering for someone, being back from leave, or asks what they need to know about a Jira issue key.
license: MIT
---

# Baton handover skill (for third-party agents)

Baton hands over Jira and Confluence work before leave or a role change, keeps a ledger while the owner is away, and catches them up when they are back. This skill tells an agent which Baton MCP tool to call and how to present the answer. Copy this file into your agent's skills folder (for Claude Code: `~/.claude/skills/baton-handover/SKILL.md`).

## Connect

1. A site admin installs Baton on the Jira site and turns on its tools: admin.atlassian.com > Apps > Sites > (your site) > Connected apps > Installed apps > Baton > View app details > Tools > "Expose tools to MCP-compatible apps" > Enable tools.
2. Add the server to any MCP client that supports remote servers with OAuth. Claude Code (suggested command):
   ```
   claude mcp add --transport http baton https://mcp.atlassian.com/forge/d6057963-94ba-4612-87e2-4b8c3ff3a1c5
   ```
   The UUID at the end is Baton's app id. In Claude Code, run `/mcp` and sign in; pick the site where Baton is installed. Atlassian's consent screen lists "Read, Write and Search" permissions for Baton: that is Atlassian's generic wording, and every Baton tool is read-only.
3. The tools act as you and only return what you can see in Jira and Confluence.

Verified: an MCP client built on the official MCP TypeScript SDK completed OAuth 2.1 against this endpoint and listed and called the tools. The Claude Code commands above are the suggested way and were not run by the author.

If a tool answers "Baton needs your permission first", open Baton once in Jira (Apps > Baton) or ask Baton one question in Rovo chat, then try again. This is a suggested workaround for a reported Atlassian issue where MCP consent does not persist for apps that use both Jira and Confluence. It did not appear in our own tests, so the workaround is untested.

Tool names are bare (`get-recap`, not `get-recap_development`) on the production install. A development install of the same app lists them with a `_development` suffix; use the names your client lists.

## Tools

| Tool | Inputs | Use it when |
|---|---|---|
| `get-handover` | none | "Do I have a handover?", "Who am I covering for?" (answers "You have no handover and are not covering anyone" when there is none) |
| `whats-waiting-on-me` | none | "What is waiting on me?", before leave, first thing after leave |
| `get-issue-brief` | `issueKey` (e.g. `PROJ-12`) | "What do I need to know about PROJ-12?", picking up a covered issue (without a handover it still gives the current status, assignee, priority and last comment) |
| `changes-since` | `since` (ISO date, optional) | "What changed on the work I cover?", "What happened since Monday?" |
| `get-recap` | `handoverId` (optional) | "Catch me up", "What did I miss?", "I'm back" |
| `get-handover-draft` | `handoverId` (optional) | Reviewing the owner's draft handover item by item |

Writing and saving the state of play, passing the baton and taking work back happen in Baton's Jira page, where the owner confirms each step. MCP tools only read.

## How to answer

- Use only facts the tools return. Never invent people, dates, statuses or decisions; say "not recorded" instead.
- Cite issue keys every time. Name people by first name. Plain sentences, no emojis.
- Issue brief: who handed it to whom and until when, the three handover lines (where it stands, what it waits on, next step), what changed since, then one suggested next step.
- Recap: the headline first, then "Waiting on you", decisions with their quotes, what came back, what closed, what is still with the cover. Skip empty sections. End with the one or two things to do first.
- Waiting on me: one line per item with who is waiting and since when; approvals last.
