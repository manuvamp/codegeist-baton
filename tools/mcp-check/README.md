# mcp-check

Connects an outside MCP client to Baton's Forge MCP endpoint, runs the OAuth 2.1 consent, lists the tools and calls the read-only ones. Results and findings: `docs/mcp-check.md`.

## Run it

Needs Node 18 or later. From this folder:

```
npm install
npm run check
```

The script prints an authorization URL and waits for the browser to reach `http://localhost:8765/callback`. Open the URL, sign in to Atlassian if asked, pick the site (one-atlas-zoyq) and accept. The script then lists the tools and calls `get-handover`, `whats-waiting-on-me` and, if it finds a `MP-n` key in those answers (or `ISSUE_KEY` is set), `get-issue-brief`.

Options (environment variables):

- `BATON_MCP_URL`: a different endpoint (default: Baton's endpoint, app id `d6057963-94ba-4612-87e2-4b8c3ff3a1c5`).
- `ISSUE_KEY`: the Jira issue key for `get-issue-brief`, e.g. `MP-26`.

## Where things go

- Tokens, the dynamic client registration and the PKCE verifier: `%TEMP%\agent-scratch\mcp-check\oauth.json`. Outside the repo. Delete the file to force a new consent.
- Results of the last run: `%TEMP%\agent-scratch\mcp-check\results.json`. Tool outputs are trimmed to 600 characters.
- The authorization URL of the last run: `%TEMP%\agent-scratch\mcp-check\auth-url.txt`.

Tokens are never printed.

## Troubleshooting

- Port 8765 in use: stop the process holding it, then rerun.
- "no callback within 10 minutes": the consent was not finished. Rerun and open the new URL.
- "User consent required" from a tool call: open Baton in Jira (or ask Baton one question in Rovo chat), then rerun. Stored tokens are reused, so no new consent is needed.
- Tool names have a suffix (e.g. `get-handover_development`): the script matches them with the suffix removed. The suffix comes from the server.
