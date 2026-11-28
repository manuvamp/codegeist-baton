# Forge platform facts for Baton (research, 2026-11-28)

Method: official docs on developer.atlassian.com fetched on 2026-11-28, plus Atlassian staff replies on community.developer.atlassian.com where docs are silent. Every fact has a source URL. "UNVERIFIED" means I could not confirm it from an official page. "INFERRED" means the docs page did not map it directly and the mapping came from scope descriptions, so check the REST reference before relying on it.

## Design implications (read this first)

What we can do:
- Rovo agent (`rovo:agent`) with `action` modules that call our Forge functions. The agent writes "state of play" text. Rovo's AI usage is paid by the customer org, not by us. We only pay Forge compute/storage/logs, and free allowances cover a hackathon (Q3).
- Open the agent from a Custom UI / UI Kit page with a prepared prompt: `rovo.open({type:"forge", agentKey, agentName, prompt})` works in all Jira and Confluence modules (Q2). This is the bridge between our gather-and-approve UI and Rovo.
- `rovo:mcp` (Preview) exposes up to 50 existing `action` modules as MCP tools at `https://mcp.atlassian.com/forge/<appId>`. Claude Code connects with one `claude mcp add --transport http` command (Q4).
- Ledger from product events (`avi:jira:updated:issue`, `avi:jira:commented:issue`, `avi:jira:assigned:issue`, Confluence page/comment events), with an `expression` filter and `ignoreSelf` (Q5). Plus a `scheduledTrigger` (5 min minimum) for catch-up and recap.
- Writes (comment, assign, watcher, create page) via `asUser()` from the UI, or `asApp()` from triggers/resolvers.
- Free demo site with Rovo via `forge site provision` (90 days) (Q8).

What we cannot do or should not count on:
- Agents run from Automation will not invoke `CREATE/UPDATE/DELETE/TRIGGER` actions (documented). So the write step must be done by our own code (UI button, resolver), not by an agent run in Automation.
- Forge docs do NOT document a built-in confirm card for non-GET actions. Atlassian's Studio page says chat always has a human approve actions, but the Forge-side mechanism is undocumented, and FRGE-1601 ("actionVerbs other than GET do not reliably get invoked") is not shown as fixed. Design: the approval gate lives in OUR UI (the user approves in the Baton page, our resolver writes). The agent only reads and drafts (GET actions).
- JSM "approval pending" events do not exist in Forge (only request-type/service-desk entity events). Approvals must be gathered by polling the JSM REST API at handover time.
- Bitbucket PR reviews from a Jira Forge app: not confirmed feasible. UNVERIFIED. Treat as out of scope.
- Teamwork Graph from Forge is Preview, always runs as the current user (no asApp), needs a registered persisted query. Optional, not on the critical path.
- Cloud Developer Bundle (free dev) sites do NOT include Rovo (Atlassian staff, Nov 2026). Use `forge site provision` demo sites.
- A licensed app (license in manifest) or a Marketplace-listed app cannot be shared by console link. Keep `licensing` off for the hackathon.

Risks:
1. `rovo:mcp` tools that use `api.asUser()` fail from external MCP clients with "User consent required" (open bug, reported Nov 19 2026). Staff workaround: also add a `rovo:agent` listing the same actions and invoke them once from Rovo chat. Plan for this in the demo. See Q4/Q6.
2. `app.rovo` metadata (tag, description, keywords) is mandatory from 2027-01-05 for apps with `rovo:mcp` or `rovo:skill`. Add it now so deploys are never blocked. Submission is Dec 22 2026, so it is not yet enforced, but it is cheap.
3. Event delivery can take up to 3 minutes. A ledger is eventually consistent. `customFields` may be omitted from payloads.
4. rovo:mcp tools run in one installation context. A community report says tool calls ran in the Confluence installation so storage written from Jira modules appeared empty (Q4). Keep ledger storage reachable from the MCP/action path, or test early.
5. Jira REST add-watcher and some Confluence scopes are INFERRED, not mapped by docs (Q6). Verify in the first deploy.
6. Time-limited demo site: 90 days, cannot be extended by the CLI.

---

## 1. `rovo:agent`, `action`, verbs, confirmation, Automation rule, `rovo:skill`

### rovo:agent manifest

Source: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent/

```yaml
modules:
  rovo:agent:
    - key: baton-agent                 # required, ^[a-zA-Z0-9_-]+$, unique in manifest
      name: Baton                      # required, max 30 characters
      description: Writes a state of play per work item   # optional
      icon: resource:assets;img/baton.svg                 # optional (resource path or absolute URL)
      prompt: resource:agent-resource;prompts/agent.txt   # required, inline text or resource path (resource path needs Forge CLI 10.6.0+)
      conversationStarters:            # optional
        - Write the state of play for my open work
      actions:                         # optional, action module keys
        - fetch-open-work
      skills:                          # optional, rovo:skill keys (Preview)
        - baton-handover
      followUpPrompt: Suggest the next useful step.   # optional
resources:
  - key: agent-resource
    path: resource/agent
```

Limits: key regex above; `name` max 30 chars; prompt resource needs CLI 10.6.0+; the agent can only reach data in the workspace where the app is installed; long inline prompts grow the manifest (manifest size limits apply).

### action manifest

Source: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/ (the page title is the `action` module)

```yaml
modules:
  action:
    - key: fetch-open-work
      name: Fetch open work
      function: fetchOpenWork          # or `endpoint:` for Forge Remote
      actionVerb: GET                  # GET | CREATE | UPDATE | DELETE | TRIGGER
      description: |
        Retrieve the user's open work items (the agent reads this to decide when to call it)
      inputs:
        accountId:
          title: Account ID
          type: string                 # string | integer | number | boolean
          required: true
          description: "Whose work to gather"
  function:
    - key: fetchOpenWork
      handler: index.fetchOpenWork
```

- All of `key, name, function, actionVerb, description, inputs` are mandatory. Each input needs `title, type, required`; `description` optional.
- Limit: "The Rovo Agent action module can only handle data up to 5 MB."
- Security note on the page: never rely on input values for authorization checks.
- Handler signature (from the issue analyst tutorial): `export const getIssues = async (payload, context) => {...}`; context is in `payload.context.jira...`; the return value is passed back to the agent. Source: https://developer.atlassian.com/platform/forge/build-a-jira-issue-analyst-rovo-agent/
- The `action` module is shared by Automation and Rovo: "The `action` module supports both Automation and Rovo" (https://developer.atlassian.com/platform/forge/manifest-reference/modules/automation-action/).

### Verbs and the Automation rule

Documented verbatim on the action page: "Agents triggered by automation rules will not invoke actions with actionVerb `CREATE`, `UPDATE`, `DELETE`, and `TRIGGER`." So in Automation only `GET` actions are callable by agents. (Source: rovo-action page above.)

Atlassian's Automation page says admins/users can also block agents from acting in automations, in which case "any agent tools that perform any kind of write action will fail", and that agents in automation "can be configured without requiring user confirmation for every action": https://support.atlassian.com/rovo/docs/agents-in-automations/

### User confirmation for write actions in interactive chat

- Product-level statement (Atlassian Studio docs): "In interactive cases, there's always a human in the loop to review and approve an action before the agent does anything." and "work items won't be updated, pages won't be edited, and emails won't be sent until a human approves them." Source: https://support.atlassian.com/studio/docs/best-practices-to-automate-agents-safely/
- Forge docs: the rovo-agent and rovo-action pages say NOTHING about a confirmation setting, flag or UI. The exact Forge mechanism is UNVERIFIED.
- Community signal (not official): a user reported that CREATE/UPDATE actions show a "Confirm" button that GET actions do not (https://community.developer.atlassian.com/t/rovo-agent-doesnt-want-to-invoke-create-action/85234). Same thread: Atlassian staff raised FRGE-1601 "Rovo actionVerbs other than GET do not reliably get invoked" on Dec 2 2024 and called GET a temporary workaround. I could not find a fix or status. A more recent thread (about 25 days old when searched) still described non-GET verbs as unreliable (https://community.developer.atlassian.com/t/rovo-agent-doesnt-want-to-invoke-create-action/85234 and related search results). Status UNVERIFIED.
- Proposed (RFC, not shipped): a ConfirmationPanel for agentic UI, https://community.developer.atlassian.com/t/rfc-155-agentic-and-mcp-ui-for-forge/103793 . Do not rely on it.
- Security requirement for Marketplace: set `actionVerb` accurately (read vs mutating) and implement your own permission checks for admin-level actions, since Rovo agents are open to all users: https://developer.atlassian.com/platform/marketplace/security-requirements/

Recommendation: make every agent-facing action `GET` (read/draft only). Do all writes from Baton's own UI after the user presses Approve. This also sidesteps FRGE-1601 and the Automation rule.

### rovo:skill (Preview)

Source: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-skill/

```yaml
modules:
  rovo:skill:
    - key: baton-handover
      source:
        dir: skills/baton-handover      # must contain SKILL.md
      dependencies:
        tools:
          - fetch-open-work             # action keys from the same app
```

`SKILL.md` front matter: `name` (1-55 chars, must match the directory name), `description` (1-1,024 chars, recommend 50+), `allowed-tools` (must include every action in `dependencies.tools`). Attach by adding the key to the agent's `skills` list. Limits: 100 MB directory uncompressed, body 500 lines or fewer, no skill-to-skill dependencies, no executable scripts, no invoke-by-name in Preview. The skill adds no scopes (scopes come from the actions). From 2027-01-05 apps with `rovo:skill` need `app.rovo` and skill names must be 55 chars or fewer. Status: Preview. Skills are optional for Baton.

---

## 2. Opening Rovo chat from a Forge frontend with a prepared prompt

Source: https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/rovo/ (page last updated Mar 23, 2026)

```js
import { rovo } from "@forge/bridge";

await rovo.open({
  type: "forge",
  agentName: "Baton",
  agentKey: "baton-agent",     // key of a rovo:agent in the SAME app
  prompt: "Write the state of play for PROJ-12, PROJ-15 ..."   // optional
});

await rovo.open({ type: "default", prompt: "Optional prompt" });   // default agent
// also documented: { type: "atlassian", agentName, prompt? } (see caveat)
rovo.isEnabled();   // boolean: is Rovo enabled in the tenant
```

- `open()` returns `Promise<void>`: opens the Rovo chat sidebar and starts a NEW conversation.
- Supported modules: all Jira modules, all Confluence modules, and in JSM only `jiraServiceManagement:organizationPanel` and `jiraServiceManagement:queuePage`. So `jira:globalPage`, `jira:issuePanel`, `confluence:globalPage` are all fine.
- Caveats: the page says non-Forge custom agents are not supported and only Forge agents from the same app can be opened, which conflicts with the documented `"atlassian"` payload type. Verify before using `"atlassian"`.
- The page does not state EAP/GA status, minimum `@forge/bridge` version, or prompt length limits. UNVERIFIED. (It started as an EAP in Nov 2025: https://community.developer.atlassian.com/t/early-access-program-forge-bridge-rovo-api/97251.)
- Known issue: one community thread reports Rovo chat did not open correctly when the call was made from an issue opened in a modal window (bridge 5.14.0): https://community.developer.atlassian.com/t/rovo-chat-doesnt-open-correctly-when-issue-open-in-modal-window/99597 . Status unknown.
- Note: the prompt is what the user sees/sends in chat. The reply stays in the Rovo sidebar. The page does not document a way for our UI to receive the agent's answer back. So "agent writes state of play per item, then user approves in Baton UI" needs either (a) the agent action writing its draft into Forge storage via a function (an `UPDATE`/`CREATE` verb is unreliable, so use a GET-verb action that also stores a draft, which is a hack against the verb's meaning, or have the user paste/confirm in chat), or (b) Baton calling `@forge/llm` directly (billed, Q3). Decide at design time. This is a design risk, not a doc fact.

---

## 3. Cost of Rovo agent reasoning vs `@forge/llm`; free allowances

Source: https://developer.atlassian.com/platform/forge/forge-platform-pricing/ (page last updated Nov 17, 2026)

- Rovo agent AI usage is paid by the customer org: Marketplace partners are "not responsible for the AI usage costs of their Rovo agents." Agent requests draw from the customer's pooled Rovo credits.
- The developer pays only Forge consumption triggered by the agent's actions (compute, storage, logs) once above the free allowance.
- `@forge/llm` (Forge LLMs API) is billed to the app: LLM Input and Output have a 0-credit free allowance and per-model overage ("Varies by model"). Atlassian's worked example used a Haiku model at 10 credits per 1M tokens (https://developer.atlassian.com/platform/forge/optimise-forge-costs/ , via search snippet, not fetched in full).
- Billing started Jan 1, 2026; invoices from Feb 1, 2026. Sandbox usage on up to five sandboxes per production site is exempt (since Apr 4, 2026). Price changes get at least 3 months notice.

Free monthly allowance per app (same page):

| Capability | Free per month | Overage |
|---|---|---|
| Functions duration | 200,000 GB-seconds | $0.000025 per GB-s |
| KVS reads | 0.1 GB | $0.055 per GB |
| KVS writes | 0.1 GB | $1.090 per GB |
| Logs writes | 1 GB | $1.005 per GB |
| SQL compute duration | 1 hr | $0.143 per hr |
| SQL compute requests | 100,000 | $1.929 per 1M |
| SQL data stored | 730 GB-hours | $0.00076850 per GB-hr |
| Object Store requests (Preview) | 5,000 | $0.001353 per 1k |
| LLM input / output | 0 credits | per model |
| Containers | 0 | billed |

Notes: the pricing table has NO invocation count line and no Custom Entity Store line (invocations are not a billed unit; function duration is). Empty KVS reads count as 1 KB. Crashed/OOM functions are billed for the lower of `timeoutSeconds` or measured time. Async invocation billing: the pricing page is silent, and a community post claims async billing starts Jul 1 2026 (https://community.developer.atlassian.com/t/questions-about-billing-for-forge-asynchronous-invocations/99871), unverified against the changelog. Quota/limit numbers live on https://developer.atlassian.com/platform/forge/platform-quotas-and-limits/ (which says some quotas "have been retired"; the sub-pages `limits-invocation`, `limits-kvs-ce`, `limits-sql`, `limits-async-events` hold the numbers and I did not fetch them).

Implication: a hackathon-scale app stays inside the free tier. KVS writes are the most expensive unit (about 20x reads), so batch ledger writes.

---

## 4. `rovo:mcp` (Preview)

Source: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/ and https://developer.atlassian.com/platform/forge/build-a-hello-world-rovo-mcp/

Status: Preview (fully supported, but may have shorter deprecation windows). Third-party client connection is also Preview.

```yaml
modules:
  rovo:mcp:
    - key: baton-mcp                    # required
      name: "Baton MCP"                 # required, max 30 chars
      tools:                            # required: action keys
        - fetch-open-work
        - get-recap
  action:
    - key: fetch-open-work
      name: Fetch open work
      function: fetchOpenWork
      actionVerb: GET
      description: |
        Retrieve open work items for a user
      inputs:
        accountId: { title: Account ID, type: string, required: true, description: "..." }
  function:
    - key: fetchOpenWork
      handler: index.fetchOpenWork
app:
  rovo:                                 # required from 2027-01-05 (see below)
    tag: baton                          # max 8 chars
    description: Work handover for Jira and Confluence   # max 100 chars
    keywords: [handover, recap, leave]  # combined length of all keywords <= 50 chars
```

- Limits: at most ONE `rovo:mcp` module per app; at most 50 tools (actions) per module; each tool key unique and under 64 chars.
- Implementation: each tool is an `action` module whose `function` handler runs the code. Input schema = the action `inputs` (title/type/required/description; types string, integer, number, boolean). Handler: `export function messageLogger(payload)`; tool inputs arrive on `payload` (e.g. `payload.message`) and context on `payload.context` (e.g. `payload.context.confluence`, `cloudId`, `moduleKey`). Return value goes back to the caller (return a string or object). Scopes are not covered on the hello-world page (they come from `permissions.scopes`).
- External exposure is OFF by default: a site/org admin enables it at Atlassian Administration > Apps > Sites > (site) > Connected apps, picks the app, then turns on tools under Tools. Per installation, per site.
- Endpoint: `https://mcp.atlassian.com/forge/<appId>` where `<appId>` is the UUID after `ari:cloud:ecosystem::app/` in `app.id`.
- Auth: OAuth 2.1 consent screen (user picks a site where the app is installed and exposure is enabled, reviews scopes and tools). Clients act within the invoking user's own permissions.
- Claude Code: `claude mcp add --transport http baton-mcp https://mcp.atlassian.com/forge/<appId>` then `/mcp` to authenticate. The hello-world page does not cover Cursor/Claude Desktop/mcp-remote ("setup varies by client"); UNVERIFIED for those.
- `asApp()` is blocked for MCP-invoked actions; `asUser()` is required and respects the end user's permissions (Rovo MCP behavior reported in the Forge docs search results; the automation-action page does not state it, so mark this UNVERIFIED at the doc level; source of the claim: search snippet from https://developer.atlassian.com/platform/forge/manifest-reference/modules/automation-action/ results and community thread below).
- KNOWN BUG (Nov 19-20, 2026): asUser tools via an external MCP client return `MCP_UNAUTHENTICATED: User consent required`, and consent does not persist for apps with both Jira and Confluence scopes. Atlassian staff confirmed it looks like a bug and gave a workaround: add a `rovo:agent` that includes the same actions and invoke those actions from the agent in a Rovo chat session once; the MCP tools then work. No fix or public issue key posted. Source: https://community.developer.atlassian.com/t/forge-rovo-asuser-tools-always-return-mcp-unauthenticated-user-consent-required-consent-does-not-persist/104088
- Other reports: `api.asUser()` returned undefined for non-admins with `userAccess.enabled=false` (https://community.developer.atlassian.com/t/rovo-mcp-api-asuser-returns-undefined-useraccess-enabled-false-despite-hasaccess-true/102510); MCP tool calls ran in the Confluence installation so storage written by Jira modules appeared empty (https://community.developer.atlassian.com/t/rovo-mcp-tool-calls-run-in-the-confluence-installation-so-forge-storage-written-by-jira-modules-is-empty/104127). Both from search listings only, not read in full. Treat as risks.

### `app.rovo` metadata (required from Jan 5, 2027)

Source: https://developer.atlassian.com/platform/forge/manifest-reference/ (app section) and the rovo-mcp / rovo-skill pages. Apps defining `rovo:mcp` or `rovo:skill` must define `app.rovo` or "future deployments will be blocked" after 2027-01-05.

| Field | Type | Required | Limit |
|---|---|---|---|
| `tag` | string | yes | 8 characters max |
| `description` | string | yes | 100 characters max |
| `keywords` | string[] | yes | combined length of all keywords 50 characters or fewer |

Skill names must be `<tag>-<skill-name>` and the full name 64 chars or fewer (shorten skill names longer than 55). Atlassian may group MCP tools under a discovery tool named like `discover_<tag>_<keywords...>`.

---

## 5. Events and scheduled triggers for the ledger

### Trigger module

Source: https://developer.atlassian.com/platform/forge/manifest-reference/modules/trigger/

```yaml
modules:
  trigger:
    - key: ledger-issue-events
      function: onIssueEvent
      events:
        - avi:jira:updated:issue
        - avi:jira:commented:issue
        - avi:jira:assigned:issue
        - avi:jira:created:issue
      filter:
        ignoreSelf: true
        expression: event.issue.fields.project.key == "PROJ"   # optional; example expression from docs filters by project/issue type
        onError: RECEIVE_AND_LOG        # IGNORE_AND_LOG (default) | IGNORE | RECEIVE_AND_LOG | RECEIVE
  function:
    - key: onIssueEvent
      handler: index.onIssueEvent
```

(The exact expression syntax above is mine. The docs page only says `expression` limits events, e.g. by project or issue type. Check the filtering guide before using it. UNVERIFIED syntax.)

- Filters: `appIsLicensed`, `ignoreSelf` (drops events the app itself caused), `expression`, `onError` (only with `expression`).
- Delivery is async: events "may take up to 3 minutes to reach your app".
- Without a filter an event fires for every matching occurrence (whole site), not only issues the app touched. The page contrasts a project-filtered trigger with "listening to all `avi:jira:updated:issue` events", and the Confluence page says "Your app needs site admin permission to access the data in event payloads". I did not find a statement that the app must be "involved" with an issue; the documented behavior is site-wide, which fits a ledger. Whether there is a per-user visibility restriction on payloads is UNVERIFIED. Quotas/retries for triggers are not documented on the page.

### Jira events (all need `read:jira-work` for issue/comment events)

Source: https://developer.atlassian.com/platform/forge/events-reference/jira/

- `avi:jira:created:issue`, `avi:jira:updated:issue` (payload has `changelog` with from/to, and `associatedUsers`), `avi:jira:deleted:issue`
- `avi:jira:assigned:issue` (changelog has assignee account IDs, null when unassigned; an updated event also fires)
- `avi:jira:commented:issue` (fires on create AND edit), `avi:jira:mentioned:comment`, `avi:jira:mentioned:issue`, `avi:jira:deleted:comment`
- `avi:jira:created|updated|deleted:worklog`, `avi:jira:created|deleted:issuelink`, attachments, versions, projects, components, users, filters, etc.
- There is NO dedicated transitioned event: a status transition arrives as `avi:jira:updated:issue` with a status item in the `changelog` (`fromString`/`toString` labels exist for status, priority, description, versions, components, project). A transition may also produce created/updated/assigned/mentioned/commented events.
- `selfGenerated` boolean on payloads is true when the app's own action caused the event.
- `customFields` is included only if 25 KB or less (`customFieldsStatus: INCLUDED`), else read via REST. Restricted comments need `read:restricted-comment-event:jira`. No cascading events on delete. `timestamp` is epoch ms.

### Confluence events

Source: https://developer.atlassian.com/platform/forge/events-reference/confluence/

Prefix `avi:confluence:`. Pages: `created:page`, `updated:page` (with `updateTrigger`), `trashed:page`, `deleted:page`, `restored:page`, `moved:page`, `viewed:page`, etc. Comments: `created:comment`, `updated:comment`, `deleted:comment`, `liked:comment`. Inline tasks: `created|updated|removed:task`. Scopes: `read:confluence-content.summary` (pages, comments), `read:confluence-content.all` (tasks). `selfGenerated` available; `atlassianId` absent for anonymous. Docs do not describe filtering by space/user other than the trigger `expression` filter.

### JSM events

Source: https://developer.atlassian.com/platform/forge/events-reference/jira-service-management/

Only `avi:jsm-entity:created|updated|deleted:` for `request-type`, `request-type-group`, `service-desk`. No approval or request-status events. JSM request/approval changes show up only as Jira issue events (`avi:jira:updated:issue`) if the approval writes issue fields/changelog. UNVERIFIED whether approval decisions appear in the changelog. Gather approvals via REST (Q6).

### scheduledTrigger

Source: https://developer.atlassian.com/platform/forge/manifest-reference/modules/scheduled-trigger/

```yaml
modules:
  scheduledTrigger:
    - key: baton-sweep
      function: sweep
      interval: hour          # fiveMinute | hour | day | week
      filter:
        appIsLicensed: true   # optional
  function:
    - key: sweep
      handler: index.sweep
      timeoutSeconds: 60
```

Limits: up to 5 scheduled triggers per app. Default function timeout 55 s, `timeoutSeconds` up to 900. First run about 5 minutes after deploy; changing any scheduled trigger resets all start times. Invocations spread evenly across the interval per installation. No user context (`context.principal` is not a user). Return values ignored; failures are not retried (next run happens at the next interval). Duplicate invocations are possible, so make handlers idempotent.

---

## 6. Acting as the user: asUser vs asApp, scopes, consent

Sources: https://developer.atlassian.com/platform/forge/apis-reference/fetch-api-product.requestjira/ and https://developer.atlassian.com/platform/forge/apis-reference/fetch-api-product.requestbitbucket/

- `api.asApp().requestJira(route\`...\`)`: runs as the app user; works regardless of who uses the app if the app has the permissions.
- `api.asUser().requestJira(...)`: runs as the current user. "Only available in modules that support the UI kit." If the user has not granted consent, the request goes out without a valid Authorization header and a 401 throws an `Error`. If uncaught, the user is prompted to grant access and the app re-initializes. So the first call from each user triggers a consent prompt.
- `api.asUser(accountId)`: calls as any user; requires offline user impersonation declared per scope; impersonated calls are restricted. Details: https://developer.atlassian.com/platform/forge/manifest-reference/permissions/#Scopes (not fetched, UNVERIFIED).
- Contexts: the requestJira page does not list resolvers, Rovo actions, triggers or scheduled triggers as supported for `asUser` (UNVERIFIED). Triggers and scheduled triggers have no user, so use `asApp` there. For Automation-invoked actions Atlassian says to always use `asUser()` and the connection user also needs an app consent entry under Connected apps (automation-action page above). For rovo:mcp actions see Q4.
- Rovo actions: the issue-analyst tutorial uses `asApp()` with `read:jira-work` (https://developer.atlassian.com/platform/forge/build-a-jira-issue-analyst-rovo-agent/), but Marketplace security rules say Rovo agents are open to all users so admin-level actions need your own permission checks.

Scopes. The Forge scope pages (https://developer.atlassian.com/platform/forge/manifest-reference/scopes-product-jira/ and .../scopes-product-confluence/ and .../scopes-product-jsm/) list scopes but do NOT map endpoints. Mappings below are INFERRED from scope descriptions unless marked otherwise. Verify each against the endpoint's REST reference page ("Forge app scopes" row) on first deploy.

| Need | Endpoint | Scope(s) |
|---|---|---|
| JQL search | `GET /rest/api/3/search/jql` | `read:jira-work` (granular: `read:issue-details:jira`, `read:jql:jira`) INFERRED |
| Add comment | `POST /rest/api/3/issue/{key}/comment` | `write:jira-work` (granular `write:comment:jira`) INFERRED |
| Assign issue | `PUT /rest/api/3/issue/{key}/assignee` | `write:jira-work` (granular `write:issue:jira`) INFERRED |
| Add watcher | `POST /rest/api/3/issue/{key}/watchers` | granular `write:issue.watcher:jira` is the safe choice; classic coverage unclear. UNVERIFIED (REST page fetch was truncated) |
| User search | `GET /rest/api/3/user/search` | `read:jira-user` INFERRED |
| Create Confluence page (v2) | `POST /wiki/api/v2/pages` | `write:confluence-content` (granular `write:page:confluence`) INFERRED |
| Read pages (by owner/author) | `GET /wiki/api/v2/pages` etc. | `read:confluence-content.summary` (granular `read:page:confluence`). Owner/author filtering is not specified; likely needs CQL (`search:confluence`). UNVERIFIED |
| Page versions / contributors | v2 versions | granular `read:content-details:confluence`. INFERRED |
| Footer comments (v2) | `GET /wiki/api/v2/pages/{id}/footer-comments` | granular `read:comment:confluence`. INFERRED |
| CQL search | `GET /wiki/rest/api/search` | `search:confluence` (classic only) |
| JSM requests | `GET /rest/servicedeskapi/request` | `read:servicedesk-request` (granular `read:request:jira-service-management`, `read:user:jira`) , VERIFIED at https://developer.atlassian.com/cloud/jira/service-desk/rest/api-group-request/ |
| JSM approvals on a request | `GET /rest/servicedeskapi/request/{key}/approval` | granular `read:request.approval:jira-service-management` + `read:user:jira` (VERIFIED same page). Answer: `POST .../approval/{approvalId}` |

JSM "pending approvals for me": the request list endpoint has `approvalStatus` (untyped string) and `requestOwnership` params, but the docs do not enumerate `approvalStatus` values, so I cannot confirm a "my pending approval" filter. UNVERIFIED. Fallback: list requests then call the per-request approval endpoint and filter on approver account ID.

Bitbucket PR reviews from a Jira Forge app: UNVERIFIED and likely not worth it. `requestBitbucket` exists with scopes like `read:pullrequest:bitbucket`, needs the Bitbucket `workspaceId` (not slug), and scopes do not chain (PR read does not imply `read:repository:bitbucket`). Whether a Jira-module app can call Bitbucket as the user was not stated in the docs. A community thread discusses mixing Jira and Bitbucket scopes (https://community.developer.atlassian.com/t/access-jira-and-bitbucket-scopes-in-the-same-forge-app/79065, search listing only). Recommendation: skip for the hackathon.

---

## 7. Teamwork Graph from Forge

Sources: https://developer.atlassian.com/platform/teamwork-graph/call-the-teamwork-graph-api/ and https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/requestTeamworkGraph/ (updated Nov 10, 2026)

- Status: Forge Preview (the search listing shows the titles with "(EAP)", but the fetched pages say Preview). Preview features get GA-level support but may change; breaking changes need at least 1-month notice in the Teamwork Graph changelog.
- Frontend: `import { requestTeamworkGraph } from '@forge/bridge'`, signature `requestTeamworkGraph(query: string, variables?: Record<string, unknown>): Promise<{data?, errors?}>`. Backend: `api.asUser().requestTeamworkGraph(...)` from `@forge/api`. ALWAYS runs as the current user, "Forge apps can't call the Teamwork Graph API as the app". Frontend call added Aug 2026 (changelog listing, not fetched: https://developer.atlassian.com/platform/teamwork-graph/changelog/).
- Manifest scopes (declare one per object type read, including intermediate objects in a traversal): `read:graph:user:atlassian`, `read:graph:team:atlassian`, `read:graph:issue:jira`, `read:graph:page:confluence`. A search snippet quoted older names `read:graph:jira` / `read:graph:confluence`, so trust the fetched page. Missing scopes do not error: results silently omit data and can be empty.
- Admin grants: "The org admin must grant the requested scopes when installing or configuring the app"; grants are per app per site. After a change, wait about a minute.
- Allowlisting: a search snippet said "Authentication failed or Unauthorized" means the app must be allowlisted via Atlassian support, but the fetched page does not mention it. UNVERIFIED.
- Query model: new apps cannot send raw Cypher; use curated queries or persisted Cypher queries registered once (query builder or registration endpoint) and called through GraphQL `customQuery(queryKey, queryParams, first: 25)` at `https://<site>.atlassian.net/gateway/api/graphql/twg`. Allow propagation time after registering. Docs example matches an `AtlassianUser` by ARI `ari:cloud:identity::user/<accountId>`, follows "created" relationships to Confluence pages and Jira work items, returns up to 25, requesting `ConfluencePage { title webUrl }` and `JiraWorkItem { summary }`.
- Examples for "items assigned to me / pages I own / collaborators": NOT on these pages. See https://developer.atlassian.com/platform/teamwork-graph/curated-queries/ and object types docs (not fetched). UNVERIFIED. Known community pitfall: failures return HTTP 200 or empty lists (https://community.developer.atlassian.com/t/reading-the-teamwork-graph-api-from-a-forge-rovo-agent-the-failures-that-return-http-200-or-an-empty-list/103629, listing only).
- Recommendation: use plain Jira JQL + Confluence CQL for Baton (deterministic and verified). Treat Teamwork Graph as a stretch for "collaborators".

---

## 8. `forge site provision`, distribution, installation links

### Demo development site

Source: https://developer.atlassian.com/platform/forge/provision-a-demo-development-site/

```
npm install -g @forge/cli@latest
forge login
forge site provision          # returns your existing active demo site if you have one
forge deploy
forge install --demo-site     # short: forge install -d  (offers to provision if none; cannot combine with --site)
```

- Includes enterprise editions of Jira, Confluence, Jira Service Management, and Rovo, with realistic seeded data.
- One active demo site per developer; active 90 days by default; the CLI cannot extend or deactivate it (no other extension route documented).
- Deploying does not provision a site. `forge install --site <site>` targets a traditional dev site instead.
- The free Cloud Developer Bundle site does NOT include Rovo (Atlassian staff, Nov 23 2026): https://community.developer.atlassian.com/t/rovo-agents-chat-not-appearing-on-new-cloud-developer-bundle-site-cant-test-forge-rovo-agent-rovo-mcp-app-for-codegeist/104157 . A related Codegeist thread about Rovo not visible on a free dev site: https://community.developer.atlassian.com/t/forge-rovo-agent-installed-but-rovo-not-visible-on-free-dev-site-codegeist-2026/103668 (listing only). Whether judges get Rovo-enabled sites: UNVERIFIED, ask the Codegeist organizers.

### Distribution / install link

Source: https://developer.atlassian.com/platform/forge/distribute-your-apps/

- Developer console > the app > Distribution page. Statuses: Not sharing (contributors only), Sharing within organization, Sharing. Enabling Sharing generates an installation link that anyone can use to install the app on their own Atlassian site. Regenerating the link disables the old one.
- Installer must be a site admin and installs onto all chosen Atlassian apps. Permission changes need admin approval. No install/site count limit is stated.
- Marketplace listing is not required for sharing. But an app that "has a license in the app manifest" or is listed on Marketplace cannot be shared by link (workaround: an unlicensed duplicate app). Apps "Sharing within organization" cannot be listed. Private Marketplace listings are not supported for Forge apps (community, older: https://community.developer.atlassian.com/t/do-forge-apps-support-private-listings-in-the-marketplace/50135).
- Deploy to production first with the Forge CLI. The page does not show `forge deploy -e production` literally, but the standard flag form is `forge deploy -e production` followed by `forge install -e production --site <site> --product jira` (command text from general Forge CLI usage, not confirmed on this page: UNVERIFIED on the exact flags). Also see "Promote an app from staging to production" (not fetched).
- No Rovo or `rovo:mcp` specific approval or review is documented on the distribution page. UNVERIFIED that none exists. The only Rovo gate found is the 2027-01-05 `app.rovo` requirement.
- The Rovo on the target site: a customer site must have Rovo enabled (use `rovo.isEnabled()` to degrade gracefully).

---

## 9. UI options

- UI Kit (`@forge/react` components, no DOM access, no arbitrary HTML) vs Custom UI (your own React app in an iframe via `resource`). Source: https://developer.atlassian.com/platform/forge/ui-kit/ . The page does not give a recommendation or a Custom UI comparison. Modern UI Kit uses `render: native`; Custom UI uses `resource` only. The UI Kit "worker runtime" mentioned there is EAP (canary sites only, not production). Do not use it. Components for charts/tables: not confirmed on that page, UNVERIFIED. `view.getContext()` and `requestTeamworkGraph` etc. come from `@forge/bridge`.
- `jira:globalPage` (full page in Jira): https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-global-page/

```yaml
modules:
  jira:globalPage:
    - key: baton-page
      title: Baton
      resource: main            # Custom UI or modern UI Kit
      render: native            # only for UI Kit; omit for Custom UI
      resolver:
        function: resolver
      layout: native            # native | basic | blank (blank is Custom UI)
      # pages: / sections: with per-entry `route` for subpages (not both)
```
  Both UI Kit and Custom UI supported. `route` lives on entries in `pages`/`sections`, not at the top level. `jira:personalSettingsPage` appears only as a "Preview" nav entry, its shape was not documented on the pages I read. UNVERIFIED.
- `jira:issuePanel`: https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-issue-panel/

```yaml
modules:
  jira:issuePanel:
    - key: baton-issue-panel
      title: Baton
      icon: https://developer.atlassian.com/platform/forge/images/icons/issue-panel-icon.svg   # required
      resource: main
      render: native            # modern UI Kit only; omit for Custom UI
      resolver: { function: resolver }
      viewportSize: medium      # only with resource
      allowMultiple: false      # max 5 instances if true
```
  Works in Jira and JSM, new issue view only. Frontend issue events can arrive a few seconds late. Per the page only users who can edit the issue see the configured button. (Treat as caveat for "who sees the panel".)
- `confluence:globalPage` and other Confluence full-page modules: not fetched. UNVERIFIED shape (the Rovo bridge page says all Confluence modules support `rovo.open`).

---

## Source index

- https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-agent/
- https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/
- https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-skill/
- https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/
- https://developer.atlassian.com/platform/forge/manifest-reference/ (app.rovo)
- https://developer.atlassian.com/platform/forge/build-a-hello-world-rovo-mcp/
- https://developer.atlassian.com/platform/forge/build-a-jira-issue-analyst-rovo-agent/
- https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/rovo/
- https://developer.atlassian.com/platform/forge/forge-platform-pricing/
- https://developer.atlassian.com/platform/forge/platform-quotas-and-limits/
- https://developer.atlassian.com/platform/forge/manifest-reference/modules/trigger/
- https://developer.atlassian.com/platform/forge/manifest-reference/modules/scheduled-trigger/
- https://developer.atlassian.com/platform/forge/events-reference/jira/
- https://developer.atlassian.com/platform/forge/events-reference/confluence/
- https://developer.atlassian.com/platform/forge/events-reference/jira-service-management/
- https://developer.atlassian.com/platform/forge/apis-reference/fetch-api-product.requestjira/
- https://developer.atlassian.com/platform/forge/apis-reference/fetch-api-product.requestbitbucket/
- https://developer.atlassian.com/platform/forge/manifest-reference/scopes-product-jira/
- https://developer.atlassian.com/platform/forge/manifest-reference/scopes-product-confluence/
- https://developer.atlassian.com/cloud/jira/service-desk/rest/api-group-request/
- https://developer.atlassian.com/platform/teamwork-graph/call-the-teamwork-graph-api/
- https://developer.atlassian.com/platform/forge/apis-reference/ui-api-bridge/requestTeamworkGraph/
- https://developer.atlassian.com/platform/forge/provision-a-demo-development-site/
- https://developer.atlassian.com/platform/forge/distribute-your-apps/
- https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-global-page/
- https://developer.atlassian.com/platform/forge/manifest-reference/modules/jira-issue-panel/
- https://developer.atlassian.com/platform/forge/ui-kit/
- https://support.atlassian.com/rovo/docs/agents-in-automations/
- https://support.atlassian.com/studio/docs/best-practices-to-automate-agents-safely/
- Community: threads 85234 (FRGE-1601), 104088 (MCP asUser consent bug), 104157 (Rovo absent on dev bundle), 99597 (rovo.open in modal)

---

## Verified during build (2026-11-28, Forge layer builder)

### Confluence from a Jira-installed app: declare multi-app compatibility (decision)
- Decision: `app.compatibility: { jira: { required: true }, confluence: { required: false } }` in `manifest.yml`. Baton installs into Jira; Confluence is connected to the same installation. Sources: https://developer.atlassian.com/platform/forge/app-compatibility/ ("The required Atlassian app governs the processes of installation, upgrade, and uninstallation"; "it can be connected to those optional Atlassian apps after it has been installed in the required Atlassian app"; only Jira and Confluence, one required; single site; Marketplace listing only as paid apps, which does not matter for a shared install link) and https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/ (for cross-product access it points to App compatibility).
- Why not two plain installs: without `compatibility`, a Jira install and a Confluence install are separate installations with separate KVS. Community report: MCP tool calls ran in the Confluence installation and saw empty KVS; adding the `compatibility` block (Jira required, Confluence optional) fixed it and both contexts saw the same keys: https://community.developer.atlassian.com/t/rovo-mcp-tool-calls-run-in-the-confluence-installation-so-forge-storage-written-by-jira-modules-is-empty/104127 (fix confirmed by the reporter; the replier is not marked as staff). Older threads: cross-product calls fail with 403 "The app is not installed on this instance" unless the app is installed in both products on the same site: https://community.developer.atlassian.com/t/errormessages-the-app-is-not-installed-on-this-instance/67085 and https://community.developer.atlassian.com/t/api-v2-update-page-code-403-message-the-app-is-not-installed-on-this-instance/68122 .
- Install order (developer): `forge install` (goes to the required app, Jira), then `forge install -p confluence` for the same site (the tutorial uses `forge install -p jira` for the mirror case: https://developer.atlassian.com/platform/forge/add-support-for-jira-as-an-optional-atlassian-app/). Customers and admins connect optional apps "via Atlassian Administration" (https://developer.atlassian.com/platform/forge/migrating-a-forge-app-to-support-multiple-atlassian-apps/); the exact menu path, and whether the shared install link offers Confluence too, are UNVERIFIED. Test on the demo site before writing the judge steps.
- If Confluence is not connected: gather reports `confluence_page` and `confluence_task` as "Confluence is not reachable from Baton on this site. Connect Baton to Confluence to include pages and tasks."; `pass` records the page step as failed with the HTTP status and still does every Jira step; `listSpaces` throws a plain message.
- Storage: Part 1 of the tutorial says "app data won't be shared between separate Atlassian apps, sites, or Forge environments" (https://developer.atlassian.com/platform/forge/build-an-app-compatible-with-confluence-and-jira/). That one multi-app installation shares KVS between its Jira and Confluence contexts is confirmed only by the community thread above: check on the first deploy by calling an MCP tool after saving a draft from the Jira page.

### Endpoint scopes, checked in the official OpenAPI specs (`x-atlassian-oauth2-scopes`)
Specs fetched 2026-11-28: https://developer.atlassian.com/cloud/jira/platform/swagger-v3.v3.json , https://dac-static.atlassian.com/cloud/confluence/openapi-v2.v3.json , https://developer.atlassian.com/cloud/confluence/swagger.v3.json .

| Endpoint (Baton use) | Classic scope ("Current") | Granular |
|---|---|---|
| POST /rest/api/3/search/jql (gather, recap) | read:jira-work | read:issue-details:jira, ... |
| POST /rest/api/3/issue/bulkfetch (items by key) | read:jira-work | read:issue:jira, read:issue.changelog:jira, ... |
| POST /rest/api/3/issue/{key}/comment | write:jira-work | write:comment:jira, ... |
| PUT /rest/api/3/issue/{key}/assignee | write:jira-work | write:issue:jira |
| POST /rest/api/3/issue/{key}/watchers | write:jira-work | write:issue.watcher:jira (UNVERIFIED above; the classic scope covers it) |
| GET/PUT/DELETE /rest/api/3/issue/{key}/properties/{prop} | read:jira-work / write:jira-work | read/write/delete:issue.property:jira |
| GET /rest/api/3/user/search, /user/bulk, /myself | read:jira-user | read:user:jira, ... |
| GET /rest/api/3/project/search?action=create | read:jira-work | read:project:jira, ... |
| GET /rest/api/3/issue/createmeta/{project}/issuetypes | read:jira-work | read:issue-meta:jira, ... |
| POST /rest/api/3/issue, POST /rest/api/3/issueLink, DELETE /rest/api/3/issue/{key} (demo data) | write:jira-work | write:issue:jira, write:issue-link:jira, delete:issue:jira |
| GET /rest/api/3/serverInfo (site URL fallback) | none listed | none listed |
| GET /wiki/rest/api/search (CQL) | search:confluence | read:content-details:confluence |
| GET/POST/PUT/DELETE /wiki/api/v2/pages[/{id}], GET .../versions | none (v2 takes granular scopes only) | read:page:confluence / write:page:confluence / delete:page:confluence |
| GET /wiki/api/v2/pages/{id}/footer-comments, /inline-comments | none | read:comment:confluence |
| POST /wiki/api/v2/footer-comments | none | write:comment:confluence |
| GET /wiki/api/v2/tasks | none | read:task:confluence |
| GET /wiki/api/v2/spaces, /spaces/{id}/operations | none | read:space:confluence |

The classic Confluence scopes (read:confluence-content.summary, read:confluence-content.all, write:confluence-content, read:confluence-space.summary, read:confluence-user) cover no endpoint Baton calls, so they are left out. `read:servicedesk-request` is left out too: approvals come from the Jira JQL `approval = myPending()` (read:jira-work), not the JSM REST API. KVS needs `storage:app`. Jira issue events need `read:jira-work`.

### Rovo action and MCP caller identity
- Action handler signature is `(payload, context)`; inputs are on `payload`; "The `context` contains the user's `accountId`"; inputs must not be used for authorization: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/
- rovo:mcp tools run the same `action` function. The rovo-mcp page does not say how identity arrives; the hello-world shows product context on `payload.context`. Baton reads `context.accountId`, then `context.principal.accountId`, then `payload.context.accountId`, and refuses to act without one (`callerFrom` in `src/forge/service.ts`). Verify on the first deploy (log `Object.keys(context)` once) if a tool answers that it cannot tell who you are.
- `asUser()` without consent throws an error named `NEEDS_AUTHENTICATION_ERR` (status 401) in `@forge/api` 6.4.3 (`out/api/fetch.js`). Resolvers let it propagate so the platform shows the consent screen (gather rethrows it; pass saves its progress first). Actions return "Baton needs your permission first. Open Baton once in Jira or ask Baton in Rovo chat, then try again."
- Action `inputs` are optional in the CLI's manifest schema (required: function, description, actionVerb, key), so tools without inputs declare none.

### Custom UI resolver context
- Documented fields: accountId, accountType, cloudId, workspaceId, localId, environmentId, environmentType, installContext, installation, license, extension. No `siteUrl`: https://developer.atlassian.com/platform/forge/runtime-reference/custom-ui-resolver/ . Baton takes the site URL from `GET /rest/api/3/serverInfo` (`baseUrl`, asApp) when the context has none.

### Manifest checks
- `app.runtime.name`: `nodejs20.x`, `nodejs22.x`, `nodejs24.x`; nodejs24.x is "(recommended)": https://developer.atlassian.com/platform/forge/manifest-reference/ . Baton uses nodejs24.x.
- `app.rovo` (tag, description <= 100 chars, keywords <= 50 chars combined) is documented (manifest reference; changelog Nov 27 2026; enforced from 2027-01-05), but Forge CLI 14.2 (bundled @forge/manifest 13.7.0) rejects it: "app should NOT have additional property 'rovo'". The newest published @forge/manifest (13.9.1, used by CLI 16.0.0) and 13.9.2-next.1 have no `app.rovo` in their schema either. It is commented out in `manifest.yml`; enable it once a CLI release accepts it (before 2027-01-05).
- rovo:skill: SKILL.md `name` must equal its directory name (lowercase, 1-55 chars); the CLI's local validator enforces it ("frontmatter field 'name' must match the parent directory name"). The platform prefixes `app.rovo.tag`: "When a skill name is prefixed with the app tag, the full name uses the format `<tag>-<skill-name>`" (manifest reference). So the skill lives in `skills/handover/` with `name: handover`, giving the full name `baton-handover`; the module key stays `baton-handover`.
- A placeholder `app.id` must look like a UUID v4 (`^[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$`); the all-zero UUID fails `forge lint`. Baton uses `00000000-0000-4000-8000-000000000000` until `forge register`.
- `forge lint` contacts the server (app lookup) before full validation. The CLI's own `@forge/manifest` `validate()` passes for Baton's manifest when `static/app/dist` exists (without it, the only error is the missing resource). Avatars need no `permissions.external.images` (the validator flags Atlassian avatar hosts as unnecessary). Custom UI keeps `permissions.content.styles: [unsafe-inline]` for Atlaskit styles.
- `save-state-of-play` keeps `actionVerb: UPDATE` as designed; FRGE-1601 (non-GET verbs unreliable) is still unverified. If it does not invoke on the demo site, switch it to `GET` (it writes only Baton's own draft).
