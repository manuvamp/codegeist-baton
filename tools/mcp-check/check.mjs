// Baton MCP check: connects an outside MCP client to the Forge rovo:mcp endpoint,
// runs the OAuth 2.1 flow (dynamic registration + PKCE, localhost callback),
// then lists the tools and calls a few read-only ones.
// Tokens and client registration live only in %TEMP%\agent-scratch\mcp-check\oauth.json
// (outside the repo). Tokens are never printed.

import http from "node:http";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { UnauthorizedError } from "@modelcontextprotocol/sdk/client/auth.js";

const SERVER_URL = process.env.BATON_MCP_URL ?? "https://mcp.atlassian.com/forge/d6057963-94ba-4612-87e2-4b8c3ff3a1c5";
const CALLBACK_PORT = 8765;
const REDIRECT_URL = `http://localhost:${CALLBACK_PORT}/callback`;
const SCRATCH = join(process.env.TEMP ?? "/tmp", "agent-scratch", "mcp-check");
const STORE_FILE = join(SCRATCH, "oauth.json");
const RESULTS_FILE = join(SCRATCH, "results.json");
const AUTH_URL_FILE = join(SCRATCH, "auth-url.txt");
const TRIM = 600;

mkdirSync(SCRATCH, { recursive: true });

const store = existsSync(STORE_FILE) ? JSON.parse(readFileSync(STORE_FILE, "utf8")) : {};
const persist = () => writeFileSync(STORE_FILE, JSON.stringify(store, null, 2));

let authUrl = null;
let codePromise = null;

function waitForCallback() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const u = new URL(req.url, REDIRECT_URL);
      if (u.pathname !== "/callback") {
        res.writeHead(404).end("not found");
        return;
      }
      const err = u.searchParams.get("error");
      const code = u.searchParams.get("code");
      const st = u.searchParams.get("state");
      res.writeHead(200, { "content-type": "text/plain" });
      res.end(err ? `Auth error: ${err}. You can close this tab.` : "Callback received. You can close this tab.");
      server.close();
      if (err) reject(new Error(`OAuth error: ${err} ${u.searchParams.get("error_description") ?? ""}`.trim()));
      else if (!code) reject(new Error("callback had no code"));
      else if (st !== store.oauthState) reject(new Error("state mismatch on callback"));
      else resolve(code);
    });
    server.on("error", reject);
    server.listen(CALLBACK_PORT);
    setTimeout(() => { server.close(); reject(new Error("no callback within 10 minutes")); }, 600000).unref();
  });
}

const authProvider = {
  get redirectUrl() { return REDIRECT_URL; },
  get clientMetadata() {
    return {
      client_name: "mcp-check",
      redirect_uris: [REDIRECT_URL],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    };
  },
  state() {
    store.oauthState ??= randomBytes(16).toString("hex");
    persist();
    return store.oauthState;
  },
  clientInformation() { return store.clientInfo; },
  saveClientInformation(info) { store.clientInfo = info; persist(); },
  tokens() { return store.tokens; },
  saveTokens(tokens) { store.tokens = tokens; persist(); },
  saveCodeVerifier(v) { store.verifier = v; persist(); },
  codeVerifier() { return store.verifier; },
  redirectToAuthorization(url) {
    authUrl = url.toString();
    writeFileSync(AUTH_URL_FILE, authUrl);
    console.log("AUTHORIZATION_URL (also in " + AUTH_URL_FILE + "):");
    console.log(authUrl);
    codePromise = waitForCallback();
  },
  invalidateCredentials(scope) {
    if (scope === "all" || scope === "tokens") delete store.tokens;
    if (scope === "all" || scope === "client") delete store.clientInfo;
    if (scope === "all" || scope === "verifier") delete store.verifier;
    persist();
  },
};

const makeClient = () => new Client({ name: "mcp-check", version: "0.1.0" });
const makeTransport = () => new StreamableHTTPClientTransport(new URL(SERVER_URL), { authProvider });

let transport = makeTransport();
let client = makeClient();
try {
  await client.connect(transport);
  console.log("CONNECTED with stored tokens");
} catch (e) {
  if (!(e instanceof UnauthorizedError)) throw e;
  console.log("AUTH_REQUIRED: open the URL above, approve, wait for the callback");
  const code = await codePromise;
  await transport.finishAuth(code);
  console.log("TOKEN_EXCHANGE_OK");
  transport = makeTransport();
  client = makeClient();
  await client.connect(transport);
  console.log("CONNECTED after OAuth");
}

const record = { server: SERVER_URL, startedAt: new Date().toISOString(), tools: [], calls: [] };

const { tools } = await client.listTools();
record.tools = tools.map((t) => ({ name: t.name, description: (t.description ?? "").slice(0, 200) }));
console.log("TOOLS:");
for (const t of tools) console.log(`  - ${t.name}`);

// The server may add an environment suffix (seen: "get-handover_development"). Match the
// exact name first, then the name with a trailing "_<env>" removed.
const pick = (base) =>
  tools.find((t) => t.name === base) ??
  tools.find((t) => t.name.replace(/_[a-z]+$/, "") === base);

function show(content) {
  const text = (content ?? [])
    .map((c) => (c.type === "text" ? c.text : `[${c.type} content]`))
    .join("\n");
  return text.length > TRIM ? text.slice(0, TRIM) + ` ...[+${text.length - TRIM} chars]` : text;
}

async function call(base, args = {}) {
  const tool = pick(base);
  if (!tool) {
    const entry = { base, listedAs: null, error: "tool not in tools/list" };
    record.calls.push(entry);
    console.log(`CALL ${base}: NOT LISTED`);
    return null;
  }
  try {
    const res = await client.callTool({ name: tool.name, arguments: args });
    const entry = { base, listedAs: tool.name, args, isError: !!res.isError, text: show(res.content) };
    record.calls.push(entry);
    console.log(`CALL ${tool.name} args=${JSON.stringify(args)} isError=${!!res.isError}`);
    console.log(entry.text);
    return res.content ?? [];
  } catch (e) {
    const entry = { base, listedAs: tool.name, args, error: String(e?.message ?? e) };
    record.calls.push(entry);
    console.log(`CALL ${tool.name} args=${JSON.stringify(args)} THREW: ${entry.error}`);
    return null;
  }
}

await call("get-handover");
await call("whats-waiting-on-me");

// Issue key: from env, else the first MP-n key seen in the two results above.
let issueKey = process.env.ISSUE_KEY;
if (!issueKey) {
  const seen = record.calls.map((c) => c.text ?? "").join(" ");
  issueKey = seen.match(/\bMP-\d+\b/)?.[0];
}
if (issueKey) {
  await call("get-issue-brief", { issueKey });
} else {
  record.calls.push({ base: "get-issue-brief", skipped: "no issue key found in results and no ISSUE_KEY set" });
  console.log("CALL get-issue-brief: SKIPPED (no issue key known)");
}

writeFileSync(RESULTS_FILE, JSON.stringify(record, null, 2));
console.log("RESULTS_WRITTEN " + RESULTS_FILE);
await client.close();
process.exit(0);
