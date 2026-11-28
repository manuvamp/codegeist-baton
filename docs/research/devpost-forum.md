# Codegeist 2026: Discussions (forum) on Rovo, installation links and judge test sites

Source: https://codegeist2026.devpost.com/forum_topics (Devpost "Discussions")
Captured 2026-11-28. Post times are Devpost's relative times ("N days ago"), counted from the capture date. Text is verbatim from Brave (document.body.innerText). No login was needed to read it.

## Matching topics (full text, author and time of each post)

### 1. Will judges' test environments have Rovo enabled?

URL: https://codegeist2026.devpost.com/forum_topics/45901-will-judges-test-environments-have-rovo-enabled
Comments shown on the page: 1

Abhishek Ruby   •   12 days ago

Will judges' test environments have Rovo enabled?

Hi, a question about judging. The rules say a project must install in a judge's test environment from the installation link. My app's Teamwork Graph connector, Rovo agent and rovo:mcp tools only work on a site where Rovo is enabled (on a site without Rovo, the Connectors page says "Rovo is disabled on this site"). The rest of the app works without Rovo. Will the judges' test environments have Rovo enabled, or should we give judges any extra setup steps for that? Thank you.

1 comment
 Email me when new comments are added

Janet Fang MANAGER   •   12 days ago

Hi Abhishek, yes, judges reviewing Rovo entries will have test sites with Rovo enabled. Atlassian has also confirmed that judges' sites will have Rovo, the Teamwork Graph API and Forge LLMs available. In your testing instructions, list what the app needs (for example, "Requires Atlassian Cloud site with Rovo enabled") and any setup steps.

---

### 2. Installation link for apps that are already listed on the Marketplace

URL: https://codegeist2026.devpost.com/forum_topics/45952-installation-link-for-apps-that-are-already-listed-on-the-marketplace
Comments shown on the page: 1

Fab Fo   •   7 days ago

Installation link for apps that are already listed on the Marketplace

Hi, a question about the access requirement. The rules ask for an installation link created with "Start sharing your app". My entry is an existing Forge app that is listed on the Atlassian Marketplace and uses licensing; it was updated during the submission period. For such apps the developer console offers no installation link. The Distribution page says "This method is not available for apps currently listed on Marketplace" and "share the app listing instead".

Is the Marketplace listing link accepted as the installation link for judging? The app is free for sites with up to 10 users and has a 30-day trial on larger sites. Or should we additionally provide an unlicensed copy of the app with an installation link?

Thank you.

1 comment
 Email me when new comments are added

Janet Fang MANAGER   •   4 days ago

Hi Fab, thanks for checking. Please provide the unlicensed copy. The Official Rules require judges to test through ""an installation link for the Project,"" so give judges an unlicensed copy of the app through an installation link, and include all setup steps in your testing instructions.

https://codegeist2026.devpost.com/rules

---

### 3. Swap a 10-minute install test? I'll install yours on my site the same day

URL: https://codegeist2026.devpost.com/forum_topics/46002-swap-a-10-minute-install-test-i-ll-install-yours-on-my-site-the-same-day
Comments shown on the page: 5

M. Faiq Febrian   •   about 24 hours ago

Swap a 10-minute install test? I'll install yours on my site the same day

Hi everyone. I'm entering Codegeist 2026 solo, and so far nobody outside my own accounts has installed my app. If you're in the same spot, let's swap: I install yours, you install mine, and we both post honest notes.

Mine is RunbookDrill (Jira, Confluence optional). It runs a surprise incident drill inside Jira, using a past incident and a real runbook. The report lists runbook gaps: signals that led to the cause but that the runbook never mentions. It doesn't rate the person, and no AI decides what goes in the report. There's a one-click sample, and the whole test takes about ten minutes.

Installation link, six steps, what it creates on your site, how to remove it, and five short questions:
https://gist.github.com/FairoLegends/82b80bd00e4013cfc9a5b35aa42f9975

I've installed it myself on a clean Jira + Confluence site and on a Jira-only site. What I'm missing is someone else's site and someone else's eyes, especially anything in the steps that confused you.

In return, I'll install your app the same day on my test site (Jira + Confluence + Rovo, I'm site admin) and reply here with notes: what worked, the numbers I saw, and the small things in the order I hit them. Just reply with your install link and steps, or a link to them.

Faiq

5 comments
 Email me when new comments are added

Oleg Naryzhnykh   •   about 11 hours ago

Hi Faiq, count me in.

Mine is Cold Read for Confluence and Jira. Before you hand over on-call, it checks what the next engineer will understand from your handoff page. A fresh reader answers the questions the next person would have from the page alone. Then Cold Read compares the page with the Jira issues and pages it links to and shows where they disagree.

Install link, steps and the numbers you should see are here
https://github.com/works-on-my-box/cold-read/blob/master/docs/JUDGES.md

It needs a Confluence site with Rovo and Jira on the same site, and a site admin for the install. The sample loads in one click and the whole path takes about ten minutes. The one-click run is paid by the app, so there are no keys or settings.

I'll install RunbookDrill on my test site and post my notes here, small things included.

Oleg

Oleg Naryzhnykh   •   about 9 hours ago

Hi Faiq, here are my notes on RunbookDrill from my test site. I went through your six steps in order and picked Checkout is slow.

1. Did it install
Yes, Jira only with the Confluence box unticked. Jira showed "Installing..." and then "Installation successful" in under 50 seconds.

2. Where I got stuck
On my project the RunbookDrill tab was not in the top row. It was the last item under More 9+ and I had to scroll the list to find it. After I opened it once it moved up into the row. A line like "if your project has many tabs look under More" would save a judge a minute.
Everything else went as written. The drill ticket opened by itself about 20 seconds after Create this drill. The note in its description told me where the panel is.
One small thing after the report. The panel still says In progress at the top and the ticket stays in To Do. I was not sure the drill was finished.

3. After the report
Yes, it was clear what to fix. Both gaps came with a concrete step to add. Compare the deploy times with when latency started and read the config diff for the connection limit. Create runbook task made DRILL-2. I moved it to Done and the reopened ticket said "1 of 2 gaps closed."
The only line that made me pause was "Runbook link not opened" under Process. The panel says it looks at the runbook and not at me, but that line reads a bit like a mark against me. I did not try Suggest runbook edit.

4. Would I use it
Before my own on-call shift, yes. Ten minutes on a past incident is a cheap way to see what the runbook leaves out. With a team I would run one drill per person in a quiet week and take the gaps to the retro. It helps that it does not score the person.

5. Quoting
Yes, you can quote 3 or 4 with my first name.

Good luck with it.
Oleg

M. Faiq Febrian   •   about 8 hours ago

Hi Oleg, thanks again. Your notes were exactly what I needed, and all three are already live: the guide now says the tab can sit under More, the panel says "Drill finished" once the report is there, and the process line reads "Runbook not opened during the drill" with a note that it doesn't change the gaps.

Here are my notes on Cold Read. Test site with Jira + Confluence, site admin, followed JUDGES.md in order.

What worked, with the numbers I saw
- Load sample handoffs: the four handoffs plus the sample page, and RD-1, RD-2 labelled cold-read-sample.
- Mira to Jon: "Cold Read · 1 critical", 5 of 5 answered from the page · 0 not on the page · 1 A, 0 B, 0 C, 4 match. The A finding was on the single next step, quoting "don't restart billing-worker while a billing run is in progress".
- After replacing the line (KEY = RD-1), the badge said "page changed". Run again took about 24 seconds and gave 0 A, 0 B, 0 C, 5 match on the first try.
- Payments Core: about 20 seconds, 5 of 5 · 0 not on the page · 1 A, 0 B, 0 C, 4 match, A on the single next step. Create Jira issue for the page owner made RD-3 in about 3 seconds, and the space table showed it under Fix in Jira.
- Space table: worst first, as you wrote.
- Try your own page (RD-4): 4 of 5 answered · 1 not on the page · 1 A, 0 B, 0 C, 4 match. "Who is waiting on whom" was the one not on the page.

Small things, in the order I hit them
1. The guide says the site needs Rovo turned on, but the panel showed "Rovo is off on this site" and every one-click run still worked. One line saying the one-click path does not need Rovo (only Suggest questions and the Rovo chat do) might stop a judge from worrying.
2. My site has only business projects. The picker chose one and everything worked, so "the first software project" could say "or any project".
3. I edited the page line through the API with the exact text from the guide, not in the editor, so I didn't test editing by hand.

Not tried: MCP tools, Run in Rovo chat, Remove sample, the budget message.

The "Read by … · page version N" line under the table made me trust the result more. Good luck with it!

Faiq

Dmytro Topka   •   about 2 hours ago

Hi Faiq, count me in.

Mine is Golden Set for Jira Service Management and Confluence. It turns resolved support requests into a test set: a customer question, the answer that solved it, and the help article that answer relies on. When someone edits that article, Golden Set shows which answers the edit just made wrong and suggests new ones. You can then re-test them in Rovo Evaluations.

Install link, steps and the numbers you should see:
https://github.com/DmitriyTopka/golden-set/blob/main/docs/JUDGES.md

It needs Jira Service Management and Confluence on the same site, and a test service project please: the demo data adds 80 resolved requests and 6 help articles, and Remove demo data takes the requests out again. Rovo is optional, the main path runs without it. About ten minutes after the install.

I'll install RunbookDrill on my test site and post my notes here, small things included.

Dmytro

Dmytro Topka   •   about 2 hours ago

Hi Faiq, here are my notes on RunbookDrill. I went through your six steps on my test site and picked Some users can't sign in, so you get a different sample from Oleg.

1. Did it install
Yes, Jira only with the Confluence box unticked. "Installing..." turned into "Installation successful" in about 65 seconds.

2. Where I got stuck
Only one place, the same as Oleg: the tab was under More, and after I opened it once it moved up into the row. Everything else went as written. The drill ticket DRILL-1 opened by itself about 30 seconds after Create this drill, a bit longer than the 15-20 in the guide.
Small thing: the RunbookDrill panel starts collapsed every time the ticket is opened, not only the first time. After I moved the task to Done and came back to DRILL-1, I had to expand it again to see the new count.

3. After the report
Yes, it was clear. I opened the runbook (RDS-4 on a Jira-only site, which worked fine), the auth log, the key rotation and the key set per replica, skipped the login page text and chose the key rotation cause. Time to submit 01:14. The report found 2 gaps, both with a concrete step: check for a key rotation before the failures, and confirm every replica loaded the new key set. Create runbook task made DRILL-2. I moved it to Done and DRILL-1 said "1 of 2 gaps closed", with runbook coverage going from 1 of 3 to 2 of 3. Both of your fixes after Oleg's notes are there: the panel says Drill finished, and the process line reads "Runbook opened during the drill".
One line made me pause. Under each gap it says "Written by the drill creator, not generated". In my view I am the drill creator, but I did not write that step: it came with the sample. Something like "Written by a person, not generated" would read right in both cases.
The drill ticket and the gap task were set to Critical priority on my site. It may just be my site's default, but a drill showing up as Critical in a real team's queue could make someone jump.
Not tried: Suggest runbook edit, Create drill from a real incident, uninstall.

4. Would I use it
Yes, before an on-call shift, and right after an incident like this one, while the team still remembers what the runbook missed. The report talks about the runbook and not the person, which makes it easier to ask someone to try it.

5. Quoting
Yes, you can quote 3 or 4 with my first name.

Good luck with it.
Dmytro

---

## Other topics on the first 3 pages

None. The Discussions list has one page only, no pager, and holds 3 topics in total: the three above. Nothing else exists to list.
