# Baton MCP check: does an outside client get working tools?

Date: 2026-11-29. Endpoint: `https://mcp.atlassian.com/forge/d6057963-94ba-4612-87e2-4b8c3ff3a1c5`
Client: `tools/mcp-check/check.mjs` (official `@modelcontextprotocol/sdk` 1.32.2, Streamable HTTP, OAuth 2.1 with dynamic client registration and PKCE, callback on `http://localhost:8765/callback`).

## Verdict

Yes, with one caveat. An outside MCP client completed the OAuth flow, listed six tools, and got real answers from four calls. The tool names carry an `_development` suffix that the README, `docs/mcp-skill.md`, `docs/DEVPOST.md` and `docs/JUDGE-INSTRUCTIONS.md` do not show (see Mismatches). This check did not test Claude Code's own `/mcp` flow, and did not hit the "User consent required" bug.

## Steps run

1. `tools/mcp-check/check.mjs` started, printed the authorization URL, waited for the callback.
2. Opened the URL in Manu's Brave (own tab). Atlassian was already signed in, so the page went straight to the consent screen "mcp-check is requesting access to Baton". The site was preselected: One-atlas-zoyq (one-atlas-zoyq.atlassian.net). Clicked Accept.
3. The redirect reached `localhost:8765/callback`. The script exchanged the code for tokens ("TOKEN_EXCHANGE_OK", "CONNECTED after OAuth").
4. The tab was closed. A second run reused the stored tokens ("CONNECTED with stored tokens") and made the calls below. Tokens live only in `%TEMP%\agent-scratch\mcp-check\oauth.json`, outside the repo, and were never printed.

A first attempt in the same session used a consent URL from a process that had died after the session restart. It was discarded and a fresh run was started. A bug in my own client (it matched tool names exactly, so it missed the suffix) was fixed and the check was rerun. Neither affects the endpoint.

## Tools as the server lists them

| Listed name | Documented name |
|---|---|
| `get-handover-draft_development` | `get-handover-draft` |
| `get-handover_development` | `get-handover` |
| `whats-waiting-on-me_development` | `whats-waiting-on-me` |
| `changes-since_development` | `changes-since` |
| `get-issue-brief_development` | `get-issue-brief` |
| `get-recap_development` | `get-recap` |

Six tools, the same six as `manifest.yml` `rovo:mcp`. Only the suffix differs.

## Results (trimmed; full text in the run log)

- `get-handover_development` `{}`: isError false. "You have no handover and are not covering anyone. Open Baton in Jira to start one."
- `whats-waiting-on-me_development` `{}`: isError false. "Waiting on you (4):" then MP-26, MP-24, MP-23, MP-21 (demo issues), each with who asked, when and the question text. The output was cut at about 600 characters by the client.
- `get-issue-brief_development` `{"issueKey":"MP-26"}`: isError false. "Baton has no handover for MP-26. Now: status Backlog; assignee Manu Vamp; priority Highest." Then the last comment from Nov 28.
- Not called: `get-handover-draft`, `changes-since`, `get-recap`. They were listed; no call was made.

## Errors

None from the endpoint. No "User consent required" and no "Baton needs your permission first" appeared in this run, so the Rovo workaround in `docs/mcp-skill.md` was not needed here. The bug may still show for other users or other tools; this run does not rule it out.

## Notes for judges

- `get-handover` returns nothing useful until a handover exists. Without one, a judge sees "You have no handover". Judges need a handover first (the demo data plus "Write it" and a pass), or the `get-issue-brief` path, which works on demo issues without one.
- The consent screen lists "Read, Write and Search" permissions for Baton. The tools themselves are read-only, but a judge will see the word Write. Say so in the Devpost text if it is asked about.
- Claude Code command (the one to give judges, from `README.md` and `docs/JUDGE-INSTRUCTIONS.md`):

  ```
  claude mcp add --transport http baton https://mcp.atlassian.com/forge/d6057963-94ba-4612-87e2-4b8c3ff3a1c5
  ```

  This check did not run that command. It used the SDK client with the same URL. Before the submission claim, run `/mcp` in Claude Code and confirm the same tool list.

## Mismatches (not edited; listed for the owner)

1. **Tool names.** The server lists `<name>_development`. `README.md` (lines 71-76), `docs/mcp-skill.md` (lines 25-34), `docs/DEVPOST.md` (lines 51, 105) and `docs/JUDGE-INSTRUCTIONS.md` use the bare names. An agent that follows the skill file would ask for names the server does not list. The suffix probably comes from the development environment the app is installed in (the live-test log calls it "Baton (DEV)"). If the production install shows a different suffix, every doc needs the new names. Check before submission.
2. **Claude Code flow not verified.** `README.md` step 3 and `docs/JUDGE-INSTRUCTIONS.md` step 3 say `/mcp`, choose baton, sign in, pick the site. This check did not test that path. Both still say `[VERIFY]`.
3. **Admin path not verified here.** `README.md` line 82 (`[VERIFY]`). The tools were already enabled (per the brief and `docs/live-test-log.md`), so this check did not repeat the admin step.
4. **Write permission on the consent screen.** `docs/DEVPOST.md` line 51 and `README.md` line 67 say read-only. The consent screen says "Read, Write and Search". Not a conflict in the tools, but the wording differs from what the user sees.

## What judges should expect to see

After the consent step, a client lists six tools and each call returns plain text. The Baton data in this check was demo data: the `whats-waiting-on-me` answer listed four demo issues, and `get-issue-brief` on MP-26 had no handover behind it.

## Production install (2026-11-29)

Baton is now the production install on the demo site (the app name has no "(DEV)"). Tools were enabled in the Atlassian admin, then the check script ran against the same endpoint (app id `d6057963-94ba-4612-87e2-4b8c3ff3a1c5`).

### Admin path (as seen 2026-11-29)

admin.atlassian.com > Organization one-atlas-zoyq > Apps (sidebar) > Sites > one-atlas-zoyq > Connected apps (sidebar) > Installed apps tab > Baton row > View app details > Tools section > "Expose tools to MCP-compatible apps" > Enable tools > dialog "Enable tools" > Enable.

Direct URL: https://admin.atlassian.com/s/d3c0be95-f5d0-41e3-a2f8-2c37bcda3a24/user-connected-apps/J0Ap1vVK9FGLE3pTHoEDjIl98v4q3G81/details?product=jira

Before the change the Tools row read "Expose tools to MCP-compatible apps: Disabled" (button "Enable tools"). After it reads "Enabled" (button "Disable tools"). The details page shows Baton, vendor Manu Parasuraman, version 2.0.0, connected to Jira and Confluence.

### Consent

The consent screen was "mcp-check is requesting access to Baton", with site one-atlas-zoyq (one-atlas-zoyq.atlassian.net) already selected. Permissions shown: "Read, Write and Search". Accepted in Manu's Brave. The callback reached `localhost:8765` and the token exchange succeeded.

### Tool names (production)

`get-handover-draft`, `get-handover`, `whats-waiting-on-me`, `changes-since`, `get-issue-brief`, `get-recap`. No suffix: the production install lists the bare names. The development install listed `<name>_development`.

### Call results

Run 1, no issue key:

- `get-handover` `{}`, isError false: "You have no handover and are not covering anyone. Open Baton in Jira to start one."
- `whats-waiting-on-me` `{}`, isError false: "Nothing is waiting on you right now."
- `get-issue-brief`: skipped, no issue key set.

Run 2, `ISSUE_KEY=MP-26` (stored tokens reused):

- `get-issue-brief` `{"issueKey":"MP-26"}`, isError false: "Baton has no handover for MP-26, and you cannot see that issue."

Not called: `get-handover-draft`, `changes-since`, `get-recap`.

### Errors

None from the endpoint. No "User consent required" and no permission message appeared. The production site has no demo data, so `whats-waiting-on-me` returns nothing, unlike the four demo issues in the development run above.
