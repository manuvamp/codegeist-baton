---
name: baton-handover
description: Use Baton (an Atlassian Forge app) from any MCP client to see what is waiting on you, brief yourself on handed-over Jira issues, follow what changed while someone is away, and get a "while you were out" recap. Use when the user mentions a handover, covering for someone, being back from leave, or asks what they need to know about a Jira issue key.
license: MIT
---

# Baton handover skill (for third-party agents)

Baton hands over Jira and Confluence work before leave or a role change, keeps a ledger while the owner is away, and catches them up when they are back. This skill tells an agent which Baton MCP tool to call and how to present the answer. Copy this file into your agent's skills folder (for Claude Code: `~/.claude/skills/baton-handover/SKILL.md`).

## Connect

1. A site admin installs Baton on the Jira site and turns on its tools: Atlassian Administration > Apps > Sites > (your site) > Connected apps > Baton > Tools.
2. Add the server to your client. Claude Code:
   ```
   claude mcp add --transport http baton https://mcp.atlassian.com/forge/<app-id>
   ```
   `<app-id>` is the UUID at the end of Baton's `app.id`. Then run `/mcp` and sign in; pick the site where Baton is installed.
3. The tools act as you and only return what you can see in Jira and Confluence.

If a tool answers "Baton needs your permission first", open Baton once in Jira (Apps > Baton) or ask Baton one question in Rovo chat, then try again. This works around a known Atlassian issue where MCP consent does not persist for apps that use both Jira and Confluence.

## Tools

| Tool | Inputs | Use it when |
|---|---|---|
| `get-handover` | none | "Do I have a handover?", "Who am I covering for?" |
| `whats-waiting-on-me` | none | "What is waiting on me?", before leave, first thing after leave |
| `get-issue-brief` | `issueKey` (e.g. `PROJ-12`) | "What do I need to know about PROJ-12?", picking up a covered issue |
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
