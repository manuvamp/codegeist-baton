# Baton: submission checklist (Codegeist 2026, due Dec 22 2026 12:00 PT; target Dec 20)

Status key: [x] done, [~] in progress, [ ] open, [M] only Manu can do.

## Eligibility and rules
- [x] Joined the hackathon on Devpost 2026-11-28 (solo; screenshot docs/research/devpost-joined.png)
- [x] Forge app integrating Jira + Confluence (+ Rovo), new work after Oct 27 2026 (repo started 2026-11-28)
- [x] Materials in English
- [x] No third-party trademarks or copyrighted music in video (use royalty-free or none)

## App
- [x] Registered (Developer Space manu-dev), deployed to development, installed on one-atlas-zoyq (Jira + Confluence)
- [x] Three acts work end to end on seeded data (live test, docs/live-test-log.md)
- [ ] Live retest after security fixes (production)
- [x] Deploy to production environment, install production on the demo site (2026-11-29)
- [x] Distribution: Sharing with anyone; install link in docs/research/distribution.md (covers Jira + Confluence)
- [ ] Install link tested on a second clean site (needs a second Atlassian site; see note)
- [ ] One-click Load demo data works on an empty site
- [ ] Template fallback verified with Rovo off (`rovo.isEnabled()` false path)
- [ ] `app.rovo` metadata: enable when the CLI accepts it (required from Jan 5 2027, judging day)

## Bonus prizes
- [~] Best Agents: rovo:agent + actions + rovo:skill (reusable), working in Rovo chat
- [~] Best MCP: rovo:mcp tools enabled in admin, reached from an external MCP client (official MCP SDK, OAuth; Claude Code itself not yet run), plus open-source skill.md (docs/mcp-skill.md)
- [ ] Teamwork Graph: only if the API returns data (default: not entered)
- [M] Marketplace bonus: Manu's yes/no (default no)

## Quality
- [x] Unit tests for gathering, risk, covers, ledger, recap, render, storage (243+)
- [~] sol-loop code review (Codex quota exhausted 2026-11-29; Claude security review done, 10 findings fixed)
- [ ] PRIVACY.md URL resolves publicly (repo private now; make public before submission)
- [ ] Judge instructions followed literally by a fresh helper with only the instructions
- [ ] Install-to-finished-handover under 3 minutes, timed

## Submission materials
- [ ] README (what, why, install, architecture, how it meets requirements)
- [ ] Judge testing instructions (Requires a Cloud site with Rovo; install link; connect Confluence; enable MCP tools; load demo data; walkthrough of 3 acts)
- [ ] Devpost text: inspiration, what it does, how we built it, challenges, accomplishments, learnings, what's next; technology requirement note; category Apps for Business Teams; bonuses
- [ ] Screenshots / gallery images (real screens from the live site)
- [ ] Demo video under 5 minutes, real screen footage, three acts, narration; uploaded public on YouTube [M upload or via Manu's account]
- [ ] Repo: decide public vs private link for Devpost (make public near submission if needed)
- [M] Final Submit on Devpost, with a click-list prepared

## Notes
- Second clean site: `forge site provision` gives one demo site per developer. Options: a free Atlassian Cloud site (no Rovo) to test install + template fallback, or a second developer account. Decide when production is ready.
