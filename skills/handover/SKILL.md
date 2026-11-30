---
name: handover
description: Hand over Jira and Confluence work before leave or a role change, brief the person covering, and catch the owner up when they are back. Use for handover drafts, state of play, what changed on covered work, one-issue briefs, and "while you were out" recaps from the Baton app.
allowed-tools: get-handover-draft save-state-of-play get-handover whats-waiting-on-me changes-since get-issue-brief get-recap
---

# Baton handover

Baton tracks one handover per owner: a draft (gathered work, not yet passed), then an active handover (passed to covers), then returned. Every tool acts as the person asking and only shows what they may see.

## Which tool when

| The person asks | Call | Then |
|---|---|---|
| "Write the state of play for my handover", "draft my handover" | `get-handover-draft` | Write three lines per item (stands, waitingOn, next; each under 140 characters), then `save-state-of-play` with the handover id and a JSON array string of `{id, stands, waitingOn, next, riskNote?}` copying each id exactly from its "ID to copy exactly" line (`page:123`, never `issue:page:123`) |
| "What do I need to know about PROJ-12?" | `get-issue-brief` with `issueKey` | Who handed it to whom, the three lines, changes since, the next step. Follow the "Viewer" line: "you" only for the owner, otherwise the owner's name |
| "Catch me up", "what did I miss", "I'm back" | `get-recap` | Headline first, then waiting on you, decisions with quotes, came back, closed, still with the cover |
| "What is waiting on me?" | `whats-waiting-on-me` | Each item with who is waiting and since when |
| "What changed on the work I cover?" | `changes-since` (optional `since` date) | Group by issue key, newest last |
| "Which handovers do I have or cover?" | `get-handover` | Summarise in two or three lines |

## Rules

- Use only facts the tools return. Never invent people, dates, statuses or decisions.
- Cite issue keys. Name people by first name. Plain words, no emojis.
- `save-state-of-play` changes only Baton's own draft. The owner reviews it and passes the baton in Baton's Jira page; nothing in Jira or Confluence changes until they do.
- If a tool says Baton needs permission, ask the person to open Baton once in Jira (Apps > Baton) and try again.
