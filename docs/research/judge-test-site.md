# Judge-test Atlassian site (clean free site for install testing)

Recorded 2026-11-29. Purpose: test how a Codegeist judge installs the Baton app on a clean site. No app installed yet.

## Site
- URL: https://baton-judge-test.atlassian.net
- Atlassian organisation: `baton-judge-test` (org id 28a8b197-3761-44a8-a7f9-6dcc0afebbea)
- Created under Manu's existing Atlassian account (Google sign-in). Other sites already on that account, not used here: one-atlas-zoyq, manuvampsworkspace-40758592.

## Plan per product
- Jira Software: **Free** (signup auto-started a 30-day Standard trial; changed to Free on 2026-11-29 via "Downgrade to Free"; "You're now on Jira Free" confirmed). No payment card entered, no paid trial kept.
- Confluence: **not added yet** (see blocker below).

## Jira project
- Name: Judge Test
- Key: KAN (the brief asked for JT; the signup flow generated KAN and the key cannot be changed in this flow)
- Template: Kanban (team type: software development, "Track work as it flows")
- Board: https://baton-judge-test.atlassian.net/jira/software/projects/KAN/boards/2
- Notable: the template created two sample work items, KAN-1 "Task 1" and KAN-2 "Task 2". Judges will see them on a fresh install; delete them if the test should start empty.
- Invite step skipped ("Do this later"). No teammates invited.

## Confluence space key
- None yet. Confluence is not on the site.

## Rovo
- Jira pages checked: no "Ask Rovo" button in the top bar. The sidebar and top bar showed no Rovo entry. Not checked on Confluence (not added).

## Blocker: adding Confluence Free to this site
- The atlassian.com Confluence signup page offers only "Go to workspace" for the existing one-atlas-zoyq site or "create a new workspace". Not used: it would create another site.
- The Jira App switcher > More Atlassian apps > App store > Confluence "Try it now" was clicked twice. Nothing visibly happened, and https://baton-judge-test.atlassian.net/wiki still returns HTTP 401 (not provisioned).
- Next step for whoever picks this up: open the App store again from the site and check whether Confluence shows a plan step (choose **Free**, never a paid trial), or add Confluence from admin.atlassian.com for the org above.
