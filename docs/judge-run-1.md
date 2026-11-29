# Judge run 1: Baton, following docs/JUDGE-INSTRUCTIONS.md only

Status: BLOCKED at step 2 (Demo data). Run stopped there, not finished. No demo data was loaded, so there was nothing to clean up. The app was not uninstalled.

Site: baton-judge-test.atlassian.net (free, no Confluence, no Rovo). Clock times are local (Windows, 2026-11-29).

## Steps

| Step | What I did | What I saw | Result | Time |
|---|---|---|---|---|
| Install link | Opened the install link in a judge tab | Listing page "Baton, By Manu Vamp (Manu Parasuraman), For Jira, Confluence", a "Get app" button, permissions list (Jira and Confluence scopes) | PROBLEM (see P1) | 11:37:42 to 11:38:20 |
| 1.1 Install, choose site | Clicked "Get app" | Dialog "Install 'Baton' by Manu Parasuraman", site picker "Choose a site" (lists one-atlas-zoyq.atlassian.net and baton-judge-test.atlassian.net). Jira listed as the target. Confluence checkbox present and UNTICKED. | PROBLEM (see P2) | 11:38:20 to 11:38:40 |
| 1.2 Accept and install | Picked baton-judge-test.atlassian.net, clicked Install | "Installing..." then "Jira: Installation successful". Dialog stayed open with Install greyed out. | OK, with P3 | 11:38:52 to 11:40:37 |
| 1.2 Close dialog | Clicked Cancel (the only button left) | Dialog closed. | PROBLEM (P3) | 11:40:40 |
| 2.1 Open Apps > Baton | Opened the Jira home (Spaces page), clicked "Apps" in the sidebar, then went to the Baton entry | Sidebar "Apps" expands to "Your apps > Baton". First click on Apps made no visible change in my first try. | OK, with P4 | 11:41:22 to 11:41:31 |
| 2.2 Consent | No "Allow access" screen appeared | Baton page loaded directly | OK (step not triggered) | 11:41:40 |
| 2.3 Demo data | Clicked "Demo data" in the Baton page (3 attempts: normal click, forced click, selector click) | No dialog, no Load form, no message. Page text unchanged. | PROBLEM (P5) BLOCKER | 11:41:45 to 11:42:40 |
| 2.4 onward (project pick, Load, hand over, pass, simulate, recap, cleanup) | Not reached | | NOT RUN | |

Total time so far (install link to the Demo data block): about 5 minutes. Total time to the finished "Welcome back" recap: not measured, the run is blocked.

## Problems

Quoted text is the instruction text as written in JUDGE-INSTRUCTIONS.md.

P1. Step 1.1 says: "Open the install link and choose your Atlassian Cloud site." The link opens a listing page first. The site picker is only behind a "Get app" button. Fix: "Open the install link. Click **Get app**, then choose your site in the 'Select a site to install this app on' list."

P2. Step 1.1 says: "The link covers both products (`product=jira&product=confluence`), so Jira and Confluence are installed together and you do not need a second pass for Confluence." On a site without Confluence the dialog installs on Jira only. The Confluence box is unticked, and the screen lists only "Jira" under "This app will be installed on". Fix: add "On a site without Confluence, leave the Confluence box unticked. Only Jira is installed. That is expected."

P3. Step 1.2 says: "Accept the permissions screen and click install." After Install the dialog shows "Installation successful" but does not close. Install is greyed out and only Cancel is left. The instructions do not say what to do next. Fix: "When the dialog shows 'Installation successful', click **Cancel** to close it (the button label does not change)." Or name the next page to open.

P4. Step 2.1 says: "In Jira, open **Apps > Baton**. (If Apps is not in the top bar, open the Apps menu in the sidebar and look for Baton.)" On this site Apps is a collapsible sidebar section, not a top-bar menu. My first click on "Apps" made no visible change. Baton is then listed under "Your apps" once the section is open. Fix: "In the Jira sidebar, expand **Apps**. Under **Your apps**, click **Baton**." Also say what to do if the section stays closed.

P5. Step 2.3 says: "Click **Demo data** (top right of the Baton page)." On the screen, "Demo data" is one of the left items beside "Hand over", "Covering" and "Welcome back", not top right. Clicking it (three ways) produced no visible response within 3 seconds: no dialog, no project picker, no Load button, no message. This is a BLOCKER for the judge run. Possible causes to check: the button needs a longer wait, it opens something inside a nested frame, or it is a tab that needs a second click. Fix: the instructions should state where the control is and what appears. The app should show a visible result on click.

P6. Step 2.2 says: "If a consent screen asks you to **Allow access**, click it." No consent screen appeared on this site. Not a problem by itself. Mention so the instruction is marked as "not triggered on a fresh install".

P7. Before install, the listing page says "This app is currently installed on at least one site or workspace." This is confusing to a judge on a fresh site. Fix: wording on the listing or a note in the instructions that it is shown for any site that has the app.

## Screenshots

Saved to `D:\hackathn fire tv\codegeist-baton\docs\screens\judge\`:
- `01-install-success-dialog.png`: install dialog with site chosen, "Installation successful" for Jira, Confluence unticked.

Not yet taken (the run was blocked before them): install screen (listing page), Baton first load, gathered items, pass confirm, success view, Welcome back recap. A second attempt at 02 (Baton page after the Demo data click) failed to write a file.

## Notes

- Tabs: my two tabs (install page, Baton page) are closed. No tab of Manu's was touched.
- Nothing invited, bought or changed on the site beyond the Baton install.
- Scratch folder: created at `%TEMP%\agent-scratch\judge-run-1` and left empty.
- To continue: someone has to find the working Demo data control on baton-judge-test (P5), then continue from step 2.3.
