# Baton: what Manu clicks to submit (Codegeist 2026)

Deadline: **Dec 22 2026, 12:00 pm PT = Dec 23, 01:30 IST.** Everything else is done and saved as a Devpost draft.

1. Open the draft: https://devpost.com/submit-to/31572-codegeist-2026-build-with-context-ship-with-confidence/manage/submissions/1326657-baton/finalization
2. Answer the two opinion questions (required, your own view):
   - "How much did this hackathon help you develop new skills or knowledge?"
   - "How likely are you to use Forge and/or Atlassian products again…?"
3. Read and, if you agree, adjust these drafted answers:
   - **"Which AI tools have you leveraged"** currently names only Rovo. Suggested honest version to paste: "In the app: Atlassian Rovo (a Rovo agent with actions and a reusable skill writes the state of play and answers questions). To build it: Claude Code (Anthropic) as a coding assistant. The app makes no other AI calls and does not use the Forge LLM API."
   - **"Your experience building with Forge"**, add what could improve (all found while building): "What could improve: the trigger filter ignoreSelf also drops changes an app makes on a user's behalf (asUser), so an app cannot see its own user-driven writes; the app.rovo metadata required for rovo:mcp from Jan 5 is not yet accepted by Forge CLI 14.2; there is no bridge API to receive a Rovo agent's reply back in the app's UI, so we save it through an action."
4. Tick the Terms box and the three eligibility boxes (age of majority, eligible jurisdiction, not an Atlassian/Devpost employee or agent) only if they are true for you.
5. Click **Submit project**.

Already in the draft: name, tagline, story, Built with (10 tags), Try it out (repo + judge instructions), video https://youtu.be/n6NhG0UY1AU, 8 gallery images with captions and thumbnail, Individual / India, category Apps for Business Teams, bonus prize Best Agents (the form allows one bonus), App ID, start date, installation link, testing instructions, technology requirement note.

## Facts if a judge or Devpost asks
- App: production install link in `docs/research/distribution.md` (unlicensed, "Sharing with anyone"). Demo site https://one-atlas-zoyq.atlassian.net expires Feb 26 2027 (judging ends Feb 3).
- Repo: https://github.com/manuvamp/codegeist-baton (public, MIT).
- Do not redeploy after Jan 5 2027 without adding `app.rovo` to the manifest (deploys of apps with rovo:mcp are blocked without it; the CLI on this machine did not accept the field yet).
