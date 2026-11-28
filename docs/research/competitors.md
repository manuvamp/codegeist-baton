# Baton: competitor check

Researched 2026-11-28 with web search and page fetches. Marketplace listing pages loaded via fetch. Marketplace search-result pages returned the same 18 "handoff"-flavoured apps whatever the query, so Marketplace coverage is search-snippet based and not exhaustive (359 hits on "handover", only page 1 seen). GitHub READMEs for Codegeist 2026 entries are self-descriptions, not verified by running them.

Acts: 1 = gather, AI state-of-play, rank, suggest cover, approve, then create Confluence page, comment, reassign, brief cover. 2 = ledger while away, plus cover person can ask agent about inherited issues. 3 = return recap and one-click take-back.

## A. Marketplace apps

| App | Vendor | URL | What it does | AI? | Acts | Confluence? | Installs / price |
|---|---|---|---|---|---|---|---|
| Out Of Office Assistant (Cloud) | resolution Reichert Network Solutions | https://www.resolution.de/out-of-office/ | Rule-based reassign (by project or JQL, dates), or add coverer as watcher; OOO comment on issues, optionally to customers; JSM approval delegation; Outlook/Gmail/Slack/Tempo sync; "claim issues back" listed (no detail); reporting gadgets (story points at risk, reassigned per coverer) | No | 1 partial (reassign, canned comment, no summary or ranking); 2 partial (reports only); 3 partial (claim back) | No | Not shown on vendor page; paid |
| Out Of Office Assistant (different listing) | Akeles Consulting | https://marketplace.atlassian.com/search?hosting=cloud&query=out+of+office | Auto-reassigns tasks when you are away | No | 1 partial | Not stated | 397 installs (unlabelled figure on search page) |
| CoverMe | Darsena | https://marketplace.atlassian.com/apps/1619381995/coverme-out-of-office-leave-cover-for-jira | Hands issues and JSM approvals to a backup, explanatory comment, team leave calendar, Outlook/Google sync; Forge-only | No | 1 partial | No | 2 installs, 0 reviews; free up to 10 users; v2.8.0 17 Nov 2026 |
| DelegateMate | Athena IT Solutions | https://marketplace.atlassian.com/apps/1233048/delegatemate-out-of-office-and-auto-assignments | Delegate unresolved tasks to a delegate user, per-project delegation, leave planning; no take-back described | No | 1 partial | No | 39 installs; free |
| User Absence Planner | ij-solutions | https://marketplace.atlassian.com/apps/1225017/user-absence-planner-out-of-office-planning-for-jira | Absence planning with deputy, auto reassign or comment, bulk handover before leave, per-field alternates (assignee vs approver), team availability on issues | No | 1 partial (bulk reassign, comment) | No | 57 installs, 5.0 from 3 reviews; paid |
| Offboarding Transfer Utility | Abenezer Anglo | https://marketplace.atlassian.com/apps/2676798432/offboarding-transfer-utility | Admin moves a departing user's filters, dashboards, project and component leads and open issues to a successor; audit record of transfers | No | 1 partial (admin transfer only; no leave case) | No | No installs shown, no reviews; paid; v4.0.0 30 Jul 2026 |
| Out of Office Sync for Jira and Microsoft | (vendor not confirmed) | https://marketplace.atlassian.com/apps/1237244/out-of-office-sync-for-jira-and-microsoft | Pulls Outlook OOO into Jira; can trigger automation to reassign | No | 1 partial | No | Not fetched |
| Passdown: Automated Shift Handoffs for JSM | Isogun Labs | https://marketplace.atlassian.com/apps/3571155481/passdown-automated-shift-handoffs-for-jsm | Detects on-call shift change, posts a plain-language handoff brief as a comment, mentions and reassigns to incoming on-call; on-demand ticket summaries. Page never says "AI" | Unclear (summaries, no model named) | 1 partial (per ticket, shift model) | No | No installs shown; free to 10 users; v2.1.0 21 Aug 2026 |
| ShiftRelay for JSM | TechnofyStore | https://marketplace.atlassian.com/apps/4033050910/shiftrelay-for-jira-service-management | Scheduled shift handoff reports (priority, SLA risk, customer replies), acknowledgement, history | No ("deterministic rules") | 1 partial (team shift report) | No | No installs, no reviews; paid; v3.1.0 31 Aug 2026 |
| Handoff Pulse: Shift Handover for Jira | Vireltix | (search listing only; a direct search did not find the page) | Structured shift handovers with owners, risks, next actions | Not stated | 1 partial | Not stated | Not shown |
| Handoff Debt Analyzer for JSM | QuantMatrix | (search listing only) | Finds reassignment churn and ping-pong | Not stated | none | No | Not shown |
| AI Issue Summary | (vendor not fetched) | https://marketplace.atlassian.com/apps/1238227/ai-issue-summary | AI summary per Jira ticket; listing names handovers as a use | Yes | none (single ticket) | No | Not fetched |
| AI for Confluence | (vendor not fetched) | https://marketplace.atlassian.com/apps/1234223/ai-for-confluence | Several Rovo agents, e.g. KB article from Jira issue; no handover mention | Yes | none | Yes | Not fetched |

Not found: no Marketplace app (Jira, Confluence or JSM) or Atlassian/partner Rovo agent that does AI-written handover or "while you were out" recap across a person's Jira plus Confluence work. Searches for Rovo agent plus handover, knowledge transfer, offboarding returned nothing relevant.

## B. Codegeist 2026 entries already public on GitHub (same hackathon, same theme)

These are the real competition. All are self-described, found 2026-11-28, several unfinished.

| Entry | Repo | What it does | AI? | Acts | Confluence? |
|---|---|---|---|---|---|
| Standby ("bus-factor fire drill") | https://github.com/himanshu748/standby | Pick teammate and away dates; lists their assigned issues, project leads, other open work in their projects and Confluence pages they own or edited; suggests cover with reasons via Teamwork Graph; handover brief; Confluence draft handover page; reassign after second confirmation; issue panel | No Rovo module; README says it is not a Rovo agent | 1 mostly (no AI state-of-play per item, no cover-person briefing, no comments on issues stated) | Yes (reads pages, writes draft) |
| Relay (Handover Radar) | https://github.com/receh0910/relay-codegeist-2026 | Orphan radar of open issues of people flagged away, deterministic risk score, successor suggestion, one-click reassign plus handover comment, handover packet, Rovo chat agent with 4 actions | No LLM in core logic; Rovo is the chat front end | 1 partial | Not mentioned |
| HandoffIQ | https://github.com/venkatkrish98/HandoffIQ | Evidence-linked handover analysis of Jira and Confluence context (decisions, risks, owners, dates), contradiction and gap detection, readiness score, approval-gated execution with audit trail, read-only Teamwork Graph lookup, Rovo agent that proposes but cannot approve | No generative AI (rule-based); agent not verified with real data | 1 partial (approval flow, audit); no acts 2 or 3 stated | Yes |
| Porchlight | https://github.com/dzaffren/porchlight | Teammate catch-up panel: open work, last 14 days activity, blockers, next; Rovo Chat agent "catch me up on Aisha" with linked tickets | Rovo agent over Jira reads | Closest to act 2/3 flavour but about "what is a teammate doing", not leave handover; no write actions seen | Not stated |
| Shiftwise | https://github.com/thato899/shiftwise-forge | Leave and shift coverage decisions (staffing solver) | No | none (no handover) | No |

Also seen, unrelated: HAE TrustFlow (hibi89), Precedent, TriagePilot.

## C. Atlassian native features

| Feature | What it does | What it does not do |
|---|---|---|
| Jira work item summary card (rolled out 27 Jul 2026), https://jirareleases.atlassian.com/announcements/get-up-to-speed-on-complex-work-items-fast | On-demand overview of one work item: status, contributors, next steps, risks, blockers, from description, comments, links, PRs, children, attachments | One item at a time, on click; no person-level view, no ranking, no cover suggestion, no write actions |
| Jira comment summaries, https://support.atlassian.com/jira-service-management-cloud/docs/summarize-an-issues-comments-using-atlassian-intelligence/ | Summarise a comment thread, shown only to the requester, vanishes on navigation | No persistence, no ledger |
| Confluence "Summarize changes", https://support.atlassian.com/confluence-cloud/docs/summarize-changes-with-atlassian-intelligence/ | Summary of edits to a page since your last visit; falls back to a page summary if nothing changed | Per page; only since last visit, so edits can be missed across visits; ignores macros and images; no cross-page recap |
| Rovo Chat / "catch me up" prompts, https://www.atlassian.com/software/confluence/ai | Ad hoc Q&A across Jira and Confluence, "catch me up on the launch" style prompts (Atlassian blog and community examples) | No packaged "what changed while X was away" digest found; user must know what to ask; nothing recorded |
| Meeting Insights Reporter agent, https://community.atlassian.com/forums/Teamwork-Collection-articles/Introducing-our-new-Rovo-Teamwork-Agent-The-Meeting-Insights/ba-p/3083114 | Updates and action items from meetings (Loom AI notes) you missed while away | Meetings only, not Jira or Confluence work items |
| Rovo agents assigned to a work item | Agent reads the item and posts output visible to the user until posted | Per item; no handover workflow |
| Jira native out of office | None. Atlassian KB: "there is no direct way to reassign the issues when an agent is on vacation" (Automation workaround only) | Whole category is left to Marketplace |
| Atlassian Home, Goals updates, Loom | Not checked in depth. No evidence found that they do handover or leave recap. Loom AI summarises videos and meetings. | Unverified, treat as not covering acts 1 to 3 |

Net: natively, acts 2 and 3 exist only as per-item or per-page on-demand summaries. Nothing keeps a ledger, nothing is person-centred, nothing hands work over or takes it back.

## D. Past Codegeist (2023 to 2025)

Checked the official winner posts for 2024 and 2025 (2023 not checked; 2020 to 2022 not checked).

- 2025 (https://www.atlassian.com/blog/development/meet-the-winners-of-codegeist-2025-atlassian-williams-racing-edition): no handover, OOO or catch-up winner. Adjacent: Frank (1st Business Teams and Best Rovo App; HR and people info, onboarding tasks from Confluence docs), Sherlock Sync (2nd Software Teams; turns hidden codebase knowledge into living docs, knowledge transfer), Sidekick4All (2nd Business Teams; Jira plus calendars, so work and time line up).
- 2024 (https://www.atlassian.com/blog/developer/codegeist-2024-winners): no related winner. JiraDoc AI (Rovo to documentation) and Runbook Rabbit are only loosely adjacent.

Takeaway: no past winner did handover. Judges have rewarded people-and-time apps (Frank, Sidekick4All) and Rovo-agent apps (Best Rovo Apps bonus), so the theme fits; the risk is the 2026 field, not history.

## Verdict

Does anything already do acts 1 to 3? No. Not as a Marketplace app, not natively, and not in any public Codegeist entry I could find.

What exists: Marketplace OOO apps (resolution, CoverMe, DelegateMate, User Absence Planner) reassign and post canned comments, with no AI, no Confluence, no ranking, and at most a "claim back" button. Offboarding Transfer Utility is admin-only ownership transfer. Passdown and ShiftRelay do shift briefs for JSM, not leave. Atlassian's own AI summarises one item or one page on demand.

Closest threat: other Codegeist 2026 entrants, and this is a crowded niche. Standby already does gather, cover suggestion, Confluence draft handover and confirmed reassign. Relay does radar, risk score, successor, reassign plus comment, and a Rovo chat agent. HandoffIQ does an approval-gated, audited handover. Porchlight does "catch me up on a teammate" in Rovo. Judges will see 3 or 4 handover-shaped apps. Note that Standby, Relay and HandoffIQ all say their core is deterministic, with no LLM; that is their weak flank for a "Rovo agent" prize.

Gaps that remain (none claimed by anyone found):
1. AI-written 3-line state of play per item (no one writes judgement; the others list and score).
2. Items beyond assigned issues: waiting-on-reply, pending JSM approvals, owned Confluence pages with recent activity, and what falls due while away, in one view.
3. Act 2: a ledger of what happened to handed-over work while the owner was out, and the cover person asking an agent about an inherited issue. Nobody has this; Porchlight is nearest but is not about handover.
4. Act 3: "while you were out" recap plus one-click take-back. Only resolution lists "claim back", with no detail and no recap.
5. Briefing the cover person, and the full approve-then-execute chain (Confluence page, per-issue comments, reassign or watcher, brief) with AI at the front.

Defensible positioning line: "Baton is the only handover that keeps going after you leave: an AI-written state of play before, a ledger and an agent for your cover while you are out, and a recap with one-click take-back when you return." Lead with the lifecycle (before, during, after), not the handover page; the handover page is what Standby, HandoffIQ and Relay already offer. Do not claim "first AI handover" (Passdown may already summarise with a model, and others will ship). Do claim the return side and the cover-person agent, and make AI visibly do the judging (risk rank, cover reasoning) so it is clearly more than rules.

Strategy notes: (a) re-check Devpost's gallery and GitHub topic "codegeist-2026" in the week before submission, as entries are appearing daily; (b) get acts 2 and 3 working end to end in the demo, since acts 2 and 3 are the only moat; (c) Relay explicitly runs on Forge free allowances with no LLM, so a Rovo agent that visibly reasons should differentiate.

## Sources
- https://www.resolution.de/out-of-office/
- https://marketplace.atlassian.com/apps/1619381995/coverme-out-of-office-leave-cover-for-jira
- https://marketplace.atlassian.com/apps/1233048/delegatemate-out-of-office-and-auto-assignments
- https://marketplace.atlassian.com/apps/1225017/user-absence-planner-out-of-office-planning-for-jira
- https://marketplace.atlassian.com/apps/2676798432/offboarding-transfer-utility
- https://marketplace.atlassian.com/apps/3571155481/passdown-automated-shift-handoffs-for-jsm
- https://marketplace.atlassian.com/apps/4033050910/shiftrelay-for-jira-service-management
- https://marketplace.atlassian.com/search?hosting=cloud&query=handover
- https://github.com/himanshu748/standby
- https://github.com/receh0910/relay-codegeist-2026
- https://github.com/venkatkrish98/HandoffIQ
- https://github.com/dzaffren/porchlight (via search snippet of PR 3 and PR 5; repo page itself returned 404 on fetch)
- https://github.com/thato899/shiftwise-forge
- https://jirareleases.atlassian.com/announcements/get-up-to-speed-on-complex-work-items-fast
- https://support.atlassian.com/confluence-cloud/docs/summarize-changes-with-atlassian-intelligence/
- https://community.atlassian.com/forums/Teamwork-Collection-articles/Introducing-our-new-Rovo-Teamwork-Agent-The-Meeting-Insights/ba-p/3083114
- https://www.atlassian.com/blog/development/meet-the-winners-of-codegeist-2025-atlassian-williams-racing-edition
- https://www.atlassian.com/blog/developer/codegeist-2024-winners
