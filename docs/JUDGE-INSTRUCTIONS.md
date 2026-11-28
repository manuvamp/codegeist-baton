# Baton: instructions for judges

Baton hands over a person's Jira and Confluence work before leave, keeps a ledger while they are away, and catches them up when they are back. These steps take you from the install link to a finished handover and recap in under 3 minutes on an empty site. <!-- [VERIFY] timed run, install to recap, under 3 minutes -->

**Requires:** an Atlassian Cloud site with Jira and Confluence. Rovo enabled for the agent steps (the app works without Rovo, using templates; steps marked "Rovo" say what you see without it). You need to be a site admin to install, and a normal user with permission to create issues and pages for everything else.

Install link: `<INSTALL_LINK>`

## 1. Install (site admin, about 1 minute)

1. Open the install link and choose your Atlassian Cloud site.
2. Choose **Jira** as the product and click **Install**. Accept the permissions screen. <!-- [VERIFY] what the install screen looks like -->
3. Connect Confluence: open the install link again and choose **Confluence** for the same site. Baton reads and writes the Confluence handover page, so this step is needed for the page in step 4. <!-- [VERIFY] whether one install link installs on both products or needs the second pass; adjust this step to match -->

## 2. Open Baton and load demo data (about 30 seconds)

1. In Jira, open **Apps > Baton**. (If Apps is not in the top bar, open the Apps menu in the sidebar and look for Baton.) <!-- [VERIFY] exact navigation on a fresh site -->
2. If a consent screen asks you to **Allow access**, click it. This only gives Baton the permissions it listed at install, as you.
3. Click **Demo data** (top right of the Baton page).
4. Pick any Jira project where you can create issues from the Project list.
5. Click **Load**. After about 15 seconds Baton shows a success message. It has created 8 issues labelled `baton-demo`, assigned to you, and one Confluence page "Demo: Checkout retry design". Demo comments start with "Demo:" and say which colleague they are on behalf of. Nothing pretends to be a real person. If your site has no other users, the issues are simply assigned to you.

## 3. Act 1: hand over (about 1 minute)

1. Open the **Hand over** tab.
2. **Why are you handing over?** Leave is selected.
3. **Away from:** pick a date 3 days from today. **Back on:** pick a date 15 days from today. (Demo due dates are set around these dates, so a few items fall due while you are away.)
4. **Default cover:** type a name and pick a colleague. Any user works, including one that is not in the demo.
5. Optional: add a note, for example "Reachable on phone for P1 only."
6. Click **Gather my work**. Baton lists about 9 items ranked High, Medium, Low, each with chips that give the reason for its rank and a suggested cover with the reason ("Was assignee until ..."). Some items have a state of play already (from the template).
7. Click **Write it with Rovo** (Rovo). Baton opens in the Rovo chat panel and writes three lines per item. Keep the panel open for a few seconds. The cards in Baton fill in and show "Written by Rovo". <!-- [VERIFY] agent run time and that the cards update live -->
   - Without Rovo: the button is replaced by a note, "Rovo is off on this site, so Baton wrote each state of play from a template." Edit any line if you like. Everything else works the same.
8. Click **Preview page** to see the Confluence handover page. Click **Done**.
9. Click **Pass the baton**. Choose the Confluence space for the page. The dialog lists exactly what will happen (issues assigned, comments added, page created). Click **Pass the baton** again.
10. The success screen shows each result and a link to the new Confluence page. Click it to open the page in Confluence. It names the cover at the top, says what needs attention this week, and lists each item with its three lines. In Jira, open one handed-over issue: it has a Baton comment, the cover as assignee, you as watcher, and a **Baton handover** panel.

## 4. Act 2: while you are away (about 30 seconds)

1. Click **Simulate the time away (demo)** on the Covering or Welcome back tab. It appears only for a handover that includes demo issues. Baton makes the changes a cover and teammates would make in a real fortnight: a decision comment, a question that mentions you, a progress note, one issue moved to Done and one handed back to you. These are marked "Demo:". <!-- [VERIFY] exact tab and label in live app -->
2. Open the **Covering** tab. This is the view of the person covering: one block per handover, each item with its state of play and the ledger since the handover. Click **Ask Baton** on an item to ask Rovo about that issue (Rovo).
3. Open an issue panel to see the ledger for that issue.

Jira events can take up to 3 minutes to appear in the ledger. You do not need to wait: the recap in the next step reads Jira directly.

## 5. Act 3: when you are back (about 30 seconds)

1. Open the **Welcome back** tab and click **I'm back** (you do not need to wait for the real return date).
2. Read the letter: "Welcome back" and a headline count, then Waiting on you, Came back to you, Decided (with the quoted sentence and who wrote it), Closed, Still with your cover, Quiet.
3. Click **Catch me up with Rovo** (Rovo). The agent gives the same recap in chat, starting with what is waiting on you. <!-- [VERIFY] -->
4. Click **Take my work back**. A plan shows what will move back to you and what will be left alone (for example an item someone reassigned elsewhere). Click **Take back N issues**. The handover is marked returned and the Confluence page gets a "Returned on" line.

## 6. Optional: use Baton from Claude Code over MCP (about 2 minutes)

Baton exposes read-only tools through `rovo:mcp`.

1. Site admin: Atlassian Administration > Apps > Sites > your site > Connected apps > Baton > Tools. Turn the tools on. <!-- [VERIFY] exact admin path and name of the setting -->
2. In a terminal:

```
claude mcp add --transport http baton https://mcp.atlassian.com/forge/d6057963-94ba-4612-87e2-4b8c3ff3a1c5
```

3. In Claude Code run `/mcp`, choose **baton**, sign in, and pick your site. <!-- [VERIFY] -->
4. Ask: "What is waiting on me?" or "What do I need to know about <an issue key from the demo>?". Claude Code calls `whats-waiting-on-me` or `get-issue-brief`.

A skill file for third-party agents is in `docs/mcp-skill.md`.

## 7. Clean up

Click **Demo data**, then **Remove**. Baton deletes the demo issues and the demo page and reports anything it could not delete.

## Troubleshooting

- **A consent screen says "Allow access".** Click it. Baton asks as you, once, for the permissions it listed at install.
- **A tool or action says Baton needs your permission first.** Open Baton once in Jira (Apps > Baton), or ask Baton one question in Rovo chat, then try again. This is a known Atlassian behaviour for apps that use both Jira and Confluence. <!-- [VERIFY] -->
- **The ledger is empty right after "Simulate the time away".** Jira events take up to 3 minutes to arrive. The Welcome back recap does not depend on them.
- **"Confluence tasks could not be read on this site".** Baton shows this when one source is unavailable and still gathers everything else.
- **There is no Write it with Rovo button.** Rovo is not enabled for your site or your account. Baton wrote every state of play from a template. You can still edit and pass.
- **Gather lists nothing.** Load Demo data first, or hand over from an account that has issues assigned to it.
- **Pass the baton reports a failed item.** Baton shows which item failed and why, with **Retry failed**. The rest went through.
- **No Demo data button, or Load fails.** Check you can create issues in the project you picked. Pick another project.
