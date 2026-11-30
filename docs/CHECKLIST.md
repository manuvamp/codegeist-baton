# Baton: submission checklist (Codegeist 2026, due Dec 22 2026 12:00 PT; target Dec 20)

Status key: [x] done, [~] in progress, [ ] open, [M] only Manu can do. Updated 2026-11-30.

## Eligibility and rules
- [x] Joined the hackathon on Devpost 2026-11-28 (solo; screenshot docs/research/devpost-joined.png)
- [x] Forge app integrating Jira + Confluence (+ Rovo), new work after Oct 27 2026 (repo started 2026-11-28)
- [x] Materials in English
- [x] No third-party trademarks or copyrighted music in video (ElevenLabs-generated music bed)

## App
- [x] Registered (Developer Space manu-dev), production deployed and installed on one-atlas-zoyq (Jira + Confluence)
- [x] Three acts work end to end on seeded data (docs/live-test-log.md, docs/live-test-2.md on production)
- [x] Distribution: Sharing with anyone; install link in docs/research/distribution.md (covers Jira + Confluence)
- [x] Install link tested on a second clean site: baton-judge-test (Jira Free, no Confluence, no Rovo, one user), judge runs 1-3
- [x] Load demo data works on an empty site (inline callout on Hand over; judge runs 2-3)
- [x] Works without Rovo (template state of play, Rovo buttons replaced by notes) and without Confluence (page step skipped)
- [ ] `app.rovo` metadata: add before any redeploy after Jan 5 2027 (CLI 14.2 rejects the field today; the deployed version keeps working)

## Bonus prizes
- [x] Best Agents (the one bonus the Devpost form allows): rovo:agent + 7 actions + reusable rovo:skill, verified live in Rovo chat
- [x] MCP: rovo:mcp tools enabled in admin, reached from an outside client (official MCP SDK, OAuth) on dev and production; open-source skill.md (docs/mcp-skill.md). Not entered as the bonus (form allows one), described in the story.
- [x] Teamwork Graph: not entered (no claim)
- [x] Marketplace bonus: not entered (default no; Manu never asked for it)

## Quality
- [x] 310 unit tests (gathering, risk, covers, ledger, recap, render, storage, resolvers, actions, triggers, degraded paths)
- [x] Claude security review: 10 findings fixed (2026-11-29)
- [~] sol-loop review: blocked by the Codex usage limit since 2026-11-29; retry scheduled 2026-11-30 15:17
- [x] PRIVACY.md resolves publicly (repo public 2026-11-30, MIT)
- [x] Judge instructions followed literally by fresh helpers (docs/judge-run-1..3.md); all found problems fixed
- [x] Timed: about 4 minutes from opening Baton to the recap on the clean site, about half of it tool overhead (judge-run-3)

## Submission materials
- [x] README, docs/JUDGE-INSTRUCTIONS.md, docs/DEVPOST.md, PRIVACY.md, LICENSE
- [x] Gallery images: 8 real screens with captions (in the Devpost draft)
- [x] Demo video 4:18, real footage, ElevenLabs narration: https://youtu.be/n6NhG0UY1AU (public)
- [x] Repo public: https://github.com/manuvamp/codegeist-baton
- [x] Devpost draft filled (3/5 steps): docs/research/devpost-draft.md
- [M] Final Submit on Devpost: click-list in docs/SUBMIT.md
