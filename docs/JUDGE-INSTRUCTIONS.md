# Baton: instructions for judges

Baton hands over a person's Jira and Confluence work before leave, keeps a ledger while they are away, and catches them up when they are back. These steps take you from the install link to a finished handover and recap on an empty site. The app's own waiting adds up to roughly 1 to 1.5 minutes on our demo site with Rovo (demo data load about 20-30 s, gather 2-4 s, Rovo about 40 s, pass 6-7 s, simulate 3-5 s, recap 1-2 s) and about 50 seconds on a Jira-only site without Rovo; your reading and clicking come on top. A tester who followed these steps on a clean Jira-only site without Rovo estimated about 6 to 7 minutes of real use from opening Baton to the Welcome back recap. That is an estimate, not a stopwatch time: the run took about 12.5 minutes, about 6 of them lost to the tester's browser automation.

**Requires:** an Atlassian Cloud site with Jira. Confluence is optional: it is only needed for the handover page, and without it Baton skips that one step. Rovo enabled for the agent steps. You need to be a site admin to install, and a normal user with permission to create issues and pages for everything else. Without Rovo, Baton uses its template state of play and hides the Rovo buttons (see the notes in steps 3, 4 and 5).

Install link (one install covers Jira, and Confluence if your site has it):

```
https://developer.atlassian.com/console/install/d6057963-94ba-4612-87e2-4b8c3ff3a1c5?signature=AYABeAYud98uFix7Mo08f23uGuwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBa0zIKcpcwUGpWN4VN1fXsgAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDCmrmRBvDOBxqJAJTAIBEIA71qho98bt9oRrKDtG%2FAzDzK2pL0K%2F51tu3D3UCey6bPA9kp1WS%2BsX9SmuvkIGv9leccsv9MkI3Jyvac0AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgFWV2eLh5SUQLUhcovxtlrcAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMKzt9P1%2BWcspuzUauAgEQgDvRKLaxf9a3z%2F%2BqJ%2BS2YTRCNTuOTdk6zMDu%2B3v%2BTZH6lwXFxpUu5xVcZ7mAYfRzC066eSbLMvWt4T4ELQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAdYivem%2BczY7B%2BHQnhHFKdsAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAw60VKU%2FDsz7YQHlzcCARCAO4nv7l7Lk5jgyX4mNdxaNOk9qRon5MxVCAuwk%2F0pSD8zwWDeyZh%2BvRlWqB%2B9WF%2BqnEyrBYc7G1wFhy6BAgAAAAAMAAAQAAAAAAAAAAAAAAAAAGSM2WoWQ5UbuuKBemv5C5%2F%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKNAQsdb1E5FB1TFnEwfKtC7W7TLY5g3SJ5%2BWgsQ%2FsM8KfTtGT53tbljOMZspbqslEYV81qsagOeU2h%2BqSYoSJxRsY%3D&product=jira&product=confluence
```

## 1. Install (site admin, about 1 minute)

1. Open the install link. It opens a listing page for Baton first (it may say "This app is currently installed on at least one site": that is shown for any app that is installed somewhere, and does not mean your site has it). Click **Get app**, then pick your site in the "Choose a site" list.
2. The dialog lists the products Baton installs on. On a site with Jira and Confluence both are ticked. On a site without Confluence only Jira is listed and the Confluence box stays unticked. That is expected: Baton works on Jira alone and, at the end, skips only the Confluence page.
3. Accept the permissions and click **Install**. When the dialog shows "Installation successful" it does not close by itself and Install turns grey. Click **Cancel** (the only button left) to close it.

Tested on the Forge demo site (Jira, Confluence and Rovo) and on a clean Jira-only site (no Confluence, no Rovo, one user). A clean site that also has Confluence was not tested separately. The first clean-site run found wording problems on the no-Confluence and no-Rovo paths; they were fixed, and the clean site was re-run after the fixes on Nov 30 (`docs/judge-run-3.md`): all three acts completed and every earlier issue was fixed.

## 2. Open Baton and load demo data (about 20 to 35 seconds)

1. In Jira, open the **Apps** section in the left sidebar. If it is collapsed, click **Apps** to expand it (it can need a second click), then under **Your apps** click **Baton**. On some sites there is also an **Apps** menu in the top bar: open it and click **Baton** there instead.
2. A consent screen that asks you to **Allow access** may or may not appear (it did not on a fresh Jira-only site). If it does, click it. It only gives Baton the permissions it listed at install, as you.
3. You land on the **Hand over** tab. If you have no handover yet, a yellow box at the top says **"Trying Baton on a test site? Load demo data first"**. In that box, pick a Jira project where you can create issues from the **Project** list (Baton preselects a normal software project, not one of Jira's sample projects) and click **Load demo data**. (The **Demo data** button at the top right of the page opens the same controls, plus **Remove**.)
4. It takes 20 to 35 seconds; the box counts the seconds ("Creating 8 issues..."). Then the box says "Demo data loaded: KEY-1..KEY-8. Now fill in the form below and press Gather my work." Baton has created 8 issues labelled `baton-demo`, assigned to you, and, if your site has Confluence, one page "Demo: Checkout retry design". Demo comments start with "Demo:" and say which colleague they are on behalf of. Nothing pretends to be a real person. If your site has no other users, the issues are simply assigned to you.

## 3. Act 1: hand over (about 1 minute of clicking)

1. Open the **Hand over** tab.
2. **Why are you handing over?** **On leave** is selected.
3. **Away from** and **Back on:** the form pre-fills them (2 days from today and 17 days from today). You can keep them. (Demo due dates fall within that window, so a few items fall due while you are away.)
4. **Default cover:** type a name and pick a colleague. Any user works, including one that is not in the demo. If you are the only user on the site, the form says so ("Nobody else on this site yet"): skip this field. With no cover Baton comments on your issues and records the state of play; nothing is reassigned.
5. Optional: add a note, for example "Reachable on phone for P1 only."
6. Click **Gather my work**. Gathering took 2.4 seconds on our demo site. Baton lists the 8 demo issues plus anything else assigned to you, ranked High, Medium, Low, each with chips that give the reason for its rank and, when other people exist on the site, a suggested cover with the reason ("Was assignee until ..."). Each item already has a state of play (from the template). While demo data is loaded, only the demo items start included; a note above the list says so, and you can tick any other item to include it.
7. Click **Write it with Rovo**. Baton opens Rovo chat with the Baton agent and a prepared prompt. The agent reads your draft, then Rovo shows a **"Please review"** card for the save action (Save state of play) with the text it wants to save. **You must click "Confirm selected"** for the lines to be saved; without the click nothing is written. After the click, the cards in Baton switch to **"Written by Rovo"** (a few seconds). On our demo site the whole step took about 40 seconds from the click to the updated cards.
   - Without Rovo: the button is replaced by a note, "Rovo is off on this site, so Baton wrote each state of play from a template." Edit any line if you like. Everything else works the same.
8. Click **Preview page** to see the Confluence handover page (without Confluence the title says Baton will not create it). Click **Done**.
9. Click **Pass the baton**. Choose the Confluence space for the page. The dialog lists exactly what will happen (issues assigned, comments added, page created). Click **Pass the baton** again. It took 6 to 7 seconds on our demo site. If your site has no Confluence, or no space you can create pages in, the dialog says "Skipped: Confluence is not available", and every Jira step still runs.
10. The success screen shows each result and a link to the new Confluence page. Click it to open the page in Confluence. Without Confluence there is no link: the screen says "Baton passed. The handover page was skipped because this site has no Confluence; everything else is done." That is expected and there is nothing to retry. It names the cover at the top, says what needs attention this week, and lists each item with its three lines. In Jira, open one handed-over issue: it has a Baton comment, the cover as assignee, you as watcher, and a **Baton handover** panel (in the issue view click **View app actions**, the grid icon beside the title, then **Baton handover**). The Baton comment shows under your own name, because Baton writes as you.

## 4. Act 2: while you are away (about 30 seconds)

1. Click **Simulate the time away (demo)** on the **Covering** or **Welcome back** tab. It appears only for an active handover that includes demo issues, and only for the owner. It takes about 5 seconds. Baton makes the changes a cover and teammates would make in a real fortnight: a decision comment, a question that mentions you, a progress note, one issue moved to Done and one handed back to you. These are marked "Demo:". With no cover nothing is assigned to a cover, so the hand-back is skipped and the message says "Simulated 3 changes. (Hand-back skipped: nothing was assigned to a cover.)".
2. Open one handed-over issue in Jira, click **View app actions**, then **Baton handover**. The panel shows who handed the issue over (and to whom, if there is a cover), the three lines, and what has happened since. Click **Ask Baton about this issue** to ask Rovo about it; the agent answers from the handover and the ledger. Without Rovo the button is replaced by a quiet note.
3. The **Covering** tab is the view of the person covering: one block per handover, each item with its state of play and the ledger since the handover, and an **Ask Baton** button per item. As the owner you will see an empty state there. To see the cover's blocks, make a second user the cover and open Baton as that user. We have not seen the Covering tab as a second user on a live site (only the owner's account was available); the cover-side screens are covered by unit tests, and the issue panel, which shows the same ledger, was checked live.

How the ledger gets its entries: changes that people make in Jira reach Baton within seconds. Changes Baton makes itself are ignored by the platform's own filter, so the simulate button records its own ledger entries. You do not need to wait for anything: the recap in the next step reads Jira directly.

## 5. Act 3: when you are back (about 30 seconds)

1. Open the **Welcome back** tab and click **I'm back** (you do not need to wait for the real return date). The recap takes 1 to 3 seconds.
2. Read the letter: "Welcome back" and a headline count, then Waiting on you, Came back to you, Decided (with the quoted sentence and who wrote it), Closed, Still with your cover (or "Still with your covers" when there are several), Quiet. A section appears only when it has something in it; with no cover there is no "Came back to you" and no "Still with ...".
3. Click **Catch me up with Rovo**. Rovo chat opens with the Baton agent, which gives the same recap in chat, starting with what is waiting on you. You do not need to confirm anything for this one (it only reads). Without Rovo the button is not shown; the recap above is complete without it.
4. Click **Take my work back**. A plan shows what will move back to you and what will be left alone (for example an item someone reassigned elsewhere, or one that is already closed). Click **Take back N issues**. The handover is marked returned and the Confluence page, if there is one, gets a "Returned on" line. With no cover nothing was reassigned: the dialog says "Nothing to take back" and the button is **Mark handover as returned**, which closes the handover.

## 6. Optional: use Baton from an MCP client (about 2 minutes)

Baton exposes six read-only tools through `rovo:mcp`: `get-handover-draft`, `get-handover`, `whats-waiting-on-me`, `changes-since`, `get-issue-brief`, `get-recap`. Any MCP client that supports remote servers with OAuth can use them. We verified the endpoint with an outside client built on the official MCP TypeScript SDK (OAuth 2.1; tools listed and called). We did not run Claude Code against it, so the Claude Code steps below are the suggested way, not a tested one.

1. Site admin, once: admin.atlassian.com > Apps > Sites > (your site) > Connected apps > Installed apps > Baton > View app details > Tools > "Expose tools to MCP-compatible apps" > **Enable tools** > **Enable**.
2. In a terminal (Claude Code):

```
claude mcp add --transport http baton https://mcp.atlassian.com/forge/d6057963-94ba-4612-87e2-4b8c3ff3a1c5
```

3. In Claude Code run `/mcp`, choose **baton**, sign in, and pick your site. Atlassian's consent screen lists "Read, Write and Search" permissions for Baton. That is Atlassian's generic wording for MCP apps; every Baton tool is a read-only GET action.
4. Ask: "What is waiting on me?" or "What do I need to know about <an issue key from the demo>?". The client calls `whats-waiting-on-me` or `get-issue-brief`. Until you have a handover, `get-handover` answers "You have no handover and are not covering anyone", which is correct; `get-issue-brief` works on a demo issue without a handover and says so.

A skill file for third-party agents is in `docs/mcp-skill.md`.

## 7. Clean up

Click **Demo data** at the top right of the Baton page, then **Remove**. Baton deletes the demo issues and the demo page and reports anything it could not delete. Only the person who loaded the demo data can remove it. It took about 15 seconds on our demo site.

## Troubleshooting

- **A consent screen says "Allow access".** Click it. Baton asks as you, once, for the permissions it listed at install.
- **A tool or action says Baton needs your permission first.** We did not meet this message in our own tests (not in Rovo chat, not over MCP). If you do, open Baton once in Jira (Apps > Baton), or ask Baton one question in Rovo chat, then try again. This is a suggested workaround for a reported Atlassian behaviour with apps that use both Jira and Confluence; we have not tested it as a fix.
- **The ledger shows nothing after "Simulate the time away".** The simulate button records its own entries, so this should not happen; reload the tab. The Welcome back recap reads Jira directly and does not depend on the ledger.
- **"Confluence tasks could not be read on this site".** Baton shows this when one source is unavailable and still gathers everything else.
- **There is no Write it with Rovo, Catch me up with Rovo or Ask Baton button.** Rovo is not enabled for your site or your account. Baton wrote every state of play from a template and says so. You can still edit and pass.
- **Rovo shows a "Please review" card and nothing changes in Baton.** Click **Confirm selected** on the card. The save only happens after that click.
- **Gather lists nothing.** Load Demo data first, or hand over from an account that has issues assigned to it.
- **Pass the baton reports a failed item.** Baton shows which item failed and why, with **Retry failed**. The rest went through. A step Baton left out on purpose (no Confluence, no cover) is not a failure and is not retried.
- **Nothing happens when you click Demo data.** The yellow box at the top of the Hand over tab does the same thing; use it. If neither responds, reload the page and tell us which browser you use.
- **No Demo data button, or Load fails.** Check you can create issues in the project you picked. Pick another project.
