# Atlassian demo site: what is there (read-only survey)

Site: https://one-atlas-zoyq.atlassian.net (org `one-atlas-zoyq`, cloud id `d3c0be95-f5d0-41e3-a2f8-2c37bcda3a24`, org id `37dbaa2c-e2e0-4486-bfc6-bf7026713790`)
Surveyed: 2026-11-28, signed in as Manu Vamp (manuparasuram01@gmail.com) through the Brave session. Nothing was created, edited, commented, installed or changed. No Rovo message was sent.

How the numbers were read: the Jira work-item search page (`/issues/`) redirects this login to an onboarding page ("What kind of work do you do?"). That was not answered. Counts and samples come from read-only REST GETs and the `approximate-count` JQL endpoint, run from the logged-in page. Issue counts are approximate.

## 1. Products

| Product | Evidence |
|---|---|
| Jira (Software, Business, Product Discovery, Service Management projects) | Jira home, project list |
| Jira Service Management | 10 service-management projects; Customers and Help centers in the Jira sidebar |
| Confluence | Sidebar link to `/wiki`, Confluence spaces page |
| Assets (Hardware section, `/jira/itam/ham`) | Jira sidebar link `Assets` and a `Hardware` entry |
| Teams, Goals, Projects | Sidebar links to home.atlassian.com (not opened) |

The app switcher was not opened. The user list also has a `OneAtlassian Bitbucket` account, but no Bitbucket product was seen in the UI.

## 2. Rovo

- **Jira:** Rovo chat is present. There is an `Ask Rovo` button in the top bar and a floating `Open Rovo Chat` button at the bottom right. The chat opens with "How can I help, Manu?" and three suggested prompts. Nothing was sent.
- **Confluence:** `Ask Rovo` button in the top bar. The Rovo panel opens there too.
- **Agent switcher in the Jira Rovo chat** ("Switch to another agent"): 6 named favourites: Product Requirements Guide, Release Notes Drafter, Dashboard Insights, Jira Triage Agent, Request Resolver, Brand Voice Crafter. Seven more rows rendered empty (not confirmed as agents).
- **Agents gallery** ("Browse agents", tabs Recommended / Your agents / Verified / Templates / All agents, `Create agent` button). The **All agents** tab lists 24 agents:
  Release Notes Drafter, Jira Triage Agent, Request Resolver, Brand Voice Crafter, Global Translator, Meeting Insights Reporter, Transcript Insights Reporter, Teamwork Trivia Host, Request Router, Social Media Writer, Dashboard Insights, OKR Generator, Customer Insights, Progress Tracker, Rovo Expert, Jira Delivery Agent, Blocker Checker, Work Organizer, Job Listing Assistant, Ops Expert, Team Recap, Work Item Planner, JSM Queue Guardrail Agent, ITSM Change Guardrail.
- **Agents page / Studio:** yes. Admin > AI and Rovo > Agents (`/o/<org>/agents`) shows "Agents", a "Manage in Studio" button, the tabs Default access and Agent2Agent, and "20 results found" (the gallery shows 24; not reconciled).

## 3. Jira projects (24, all in one list)

Counts are approximate (`approximate-count`). Lead as shown in the project list.

| Key | Name | Type | Lead | Issues |
|---|---|---|---|---|
| CLSD | Commercial Legal Service Desk | Service management | Alana Grant | 5 |
| CX | Core Experience | Product Discovery | config-fy26-bot | 5 |
| DESIGN | Design | Company-managed business | Alana Grant | 7 |
| EO | Employee Onboarding | Team-managed business | Alana Grant | 13 |
| ENGS | Engineering Support | Service management | Alana Grant | 29 |
| FAC | Facilities | Service management | Mitch Davis | 266 |
| HAM | HAM | Service management | provision-fy26-5-bot | 0 |
| HR | Human Resources | Service management | Alana Grant | 82 |
| INV | Inventory Management | Service management | Ada Isadora | 291 |
| ITO | IT Operations | Service management | Mitch Davis | 9,640 |
| ITS | IT Support | Service management | Alana Grant | 6,189 |
| LEO | Legal Team | Team-managed business | Alana Grant | 55 |
| MC | Marketing Content | Company-managed business | Alana Grant | 56 |
| MS | Marketing Services | Service management | Alana Grant | 1 |
| MSD | Marketing Software Development | Company-managed software | Alana Grant | 18 |
| MOB | Mobile Application | Product Discovery | config-fy26-bot | 9 |
| MOBL | Mobile Dev | Company-managed software | Mitch Davis | 53 |
| MPLAT | Mobile Platform | Product Discovery | config-fy26-bot | 31 |
| MP | Mobile Program | Company-managed software | Alana Grant | 4 |
| PLAT | Platform Development | Company-managed software | Mitch Davis | 31,161 |
| PROC | Procurement | Company-managed business | Kevin Campbell | 125 |
| SALES | Sales | Company-managed business | Max Taylor | 30 |
| SECOPS | Security Operations | Service management | Alana Grant | 149 |
| TD | Tally Dev | Company-managed software | field-demo-bot | 0 |

Totals: 24 projects (10 service management, 6 business, 5 software, 3 product discovery). About 48,219 issues in all. Almost all of it sits in PLAT (31,161) and ITO (9,640), then ITS (6,189).

### The two biggest projects

**PLAT (Platform Development), 31,161 issues**
- Sample, newest first:
  - PLAT-33509, "Salesforce service connector patch", Alana Grant, High, To Do
  - PLAT-33508, "Commerce app connector buildout", Jennifer Evans, High, To Do
  - PLAT-33507, "Customer application auth update", Alana Grant, Highest, To Do
  - PLAT-33506, "Setup product feature improvement", Mitch Davis, Highest, To Do
  - PLAT-33505, "Notifications upgrade for platform links", Alana Grant, Critical, To Do
- Comments: none in the sample (0 each).
- Due dates: none. `duedate is not EMPTY` returns 0.
- Priority: 11,597 of 31,161 are High or Highest.
- Assignee: all 31,161 have one.

**ITO (IT Operations), 9,640 issues**
- Sample, newest first:
  - ITO-9641, "Dashloop API update to improve performance on network syncs across devices", Kevin Campbell, High, Planning, 1 comment
  - ITO-9640, "Data sync issues between services in dev environment", Ryan Lee, Medium, Open, 0 comments
  - ITO-9639, "Service degradation on customer-support chat application in production", Ryan Lee, Medium, Open, 0 comments
  - ITO-9638, "High memory usage on user-authentication service in production", Ryan Lee, Medium, Open, 0 comments
  - ITO-9637, "Latency increase on reporting-service in staging", Ryan Lee, Medium, Open, 0 comments
- Due dates: none. `duedate is not EMPTY` returns 0.
- Priority: 5,157 of 9,640 are High or Highest.
- Assignee: 3,584 assigned, 6,056 unassigned.

The third-largest, ITS (IT Support), has more comments than the two above. Sample: ITS-6262 "Network synching error with Dashloop" has 18 comments; ITS-6259 has 5. Its issues carry Critical priorities and a `Dashloop` theme (not checked beyond the sample).

Comment search (`comment ~ "*"`) returned 0 for both, which is not reliable. Trust the sample figures, not the search.

## 4. People

- **Users endpoint:** 211 accounts in total (paged).
- **Real people (Atlassian accounts, active), 10:** Alana Grant, Mitch Davis, Ada Isadora, Jennifer Evans, Cassi Owens, Emma Paris, Kevin Campbell, Max Taylor, Ryan Lee, and the owner Manu Vamp.
- **Service and bot accounts:** field-demo-bot, config-fy26-bot, provision-fy26-4-bot, provision-fy26-5-bot, OneAtlassian Bitbucket (and a second OneAtlassian Bitbucket0).
- **Customers:** 11 (Peter Mayhew, Bruce Banner, Kenneth Rogers, Alison Swift, John Doe, Johny Appleseed, Jack Daniel, Adam Miro, Duncan Idaho, Tyrion Lannister, Gob Bluth).
- **Former users:** 63, all inactive.
- **Apps:** 120 app accounts, including the Rovo agents.
- **Seeded people vs owner:** nine seeded people plus the owner. The owner is not the lead of any project.
- **Owner on issues:** `assignee = currentUser()` returns 0. Manu is assigned to no issues.

## 5. Confluence

12 spaces (REST `/wiki/rest/api/space`):

| Key | Name | Type | Pages |
|---|---|---|---|
| SPT | G'day | global | 22 |
| MD | Mobile Development | global | 20 |
| HR | Human Resources | global | 19 |
| ITO | IT Operations | global | 19 |
| ITS | IT Support | global | 15 |
| ENGS | Engineering Support | global | 13 |
| MAR | Marketing | global | 13 |
| LEGAL | Legal | global | 10 |
| MSD | Marketing Software Development | collaboration | 7 |
| SECOPS | Security Operations | global | 7 |
| EO | Employee Onboarding | global | 5 |
| TK | Tally KB | knowledge_base | 0 |

- Total: 150 pages. Largest space: G'day (SPT), 22 pages.
- Owner: `creator = currentUser()` returns 0, `contributor = currentUser()` returns 0. Manu owns no pages.
- Sample page titles (ITO, most recent): "PIR - workday - web 404 error", "billing system is slow - postmortem report", "error on submit bill payments - postmortem report".

## 6. JSM

- Service-management projects: CLSD, ENGS, FAC, HAM, HR, INV, ITO, ITS, MS, SECOPS (10). HAM has no issues.
- Approvals: `approval = myPending()` returns 0. `approval is not EMPTY` returns 0. So there are no approval-gated requests visible to this account. Not checked per project.
- Customers and Help centers pages exist in the Jira sidebar; not opened.

## 7. Admin (admin.atlassian.com, reachable)

- Org overview: products shown are Jira and Confluence. Rovo credits used in the last 7 days: 0. Active users (last 4 weeks): 0. Open requests for app access: 0.
- Sidebar: Overview, Directory, Apps, Connectors (All connectors, Code context, Atlassian MCP server, Teamwork Graph CLI), AI and Rovo (Overview, Trends, Access, Agents, Rovo settings), Security, Data management, Insights, Usage, Billing and subscriptions, Organisation settings.
- **Rovo:** the AI and Rovo section exists, and Rovo chat works in Jira and Confluence (no toggle for it was read). Rovo settings > Beta features: "Enable beta features" is **on**. Beta items listed: Rovo Dev, Web access, Search bookmarks.
- **Atlassian MCP server** (Connectors): page exists with tabs Domains, Permissions, Authentication. Domains: "Allow Atlassian supported domains" option; custom domains "Showing 0 results" (none added). The toggle's state was not read.
- Agents: "Manage in Studio" button; 20 results.

## Not done / gaps

- App switcher not opened; products taken from the sidebar.
- Jira issue search page (`/issues/`) redirects to onboarding for this login; counts come from REST.
- Comment and due-date checks are from samples and the `duedate` count, not a full survey.
- Admin "Apps" and Security sections not opened.
- MCP toggle state not read.
- Users endpoint may be capped; counts are from a paged read of 211 accounts.

## Screenshots (in this folder)

- `demo-site-jira-projects.png`: Jira Spaces (project) list, 24 projects
- `demo-site-rovo-chat.png`: Rovo chat panel open (captured on the Confluence page, same panel; nothing sent)
- `demo-site-confluence-spaces.png`: Confluence spaces page
