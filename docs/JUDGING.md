# Simulated judging log

A panel of three simulated judges scored the repo against the official Codegeist 2026 criteria (docs/RULES.md). After each round the findings were fixed and the panel ran again, until the scores stopped moving. The judges were told not to penalize the manual steps in docs/TODO-BY-HAND.md (deploy, install link, video, Marketplace submission) and to judge as if those were done as documented.

These are simulated judges (AI reviewers with fixed personas). They are useful for finding weak spots, not as a prediction of the real result.

| Judge | Persona | Weighs most |
|---|---|---|
| 1 | Senior Forge platform engineer | Technological Implementation |
| 2 | VP of Engineering who knows the bus-factor and engineering-analytics tools | Potential Impact, Innovation |
| 3 | Atlassian product designer and developer advocate | Design, Presentation, install experience |

All five criteria are scored 1 to 10 and weighted equally.

## Round 1, commit 8388341

| Judge | Tech | Design | Impact | Innovation | Presentation | Mean |
|---|---|---|---|---|---|---|
| 1 | 7.4 | 7.0 | 6.8 | 7.0 | 7.2 | 7.1 |
| 2 | 7.4 | 7.0 | 6.8 | 6.6 | 7.2 | 7.0 |
| 3 | 7.0 | 6.8 | 7.2 | 7.0 | 7.0 | 7.0 |
| **Panel** | **7.27** | **6.93** | **6.93** | **6.87** | **7.13** | **7.03** |

Bonus competitiveness (panel average): Teamwork Graph 7.8, Agents 6.3, MCP 2.0 (not entered), Marketplace 2.0 (not entered).

What all three judges raised:

- **Closing a ticket counted as knowledge.** A closed handover item was a full contribution, which is easy to game.
- **MCP bonus not entered.** Adding `rovo:mcp` is cheap and the actions already exist.
- **The agent couldn't act**, only answer.
- **The first screen showed a grid, not an answer.** Rows weren't sorted by risk and the cells didn't look clickable.
- **Privacy gaps.** The evidence view and the agent named people even with what-if off. There was no audit of what-if runs, and the demo opened on a resignation.
- **Robustness.** The close loop relied on an app-context read. A stale cache blocked the first paint. Live reads could be partial without saying so.
- **Live-mode onboarding** needed a hand-typed JSON map.
- **Thresholds were never shown to be stable.** Removing the expert lowered the bar for everyone else.

### Changes after round 1

- Handover credit is now **practice**. It fades with a 30-day time constant unless the person then does real work in that lane, and the map, issue panel and handover list show Practice or Counts in full. Re-dated sample history never counts as new work.
- What-if **keeps today's bar**: counts can only fall. `npm run calibrate` sweeps 48 settings, and Maya's story now holds in 32 of them (it was 15). See docs/METHOD.md.
- **New modules:**
  - `rovo:mcp`, with four tools
  - `rovo:skill` `service-coverage`, an open SKILL.md
  - a CREATE action `create-handover-items`, which drafts, confirms, then creates
  - `jira:issuePanel` on handover items
  - `jira:dashboardGadget`
  - a weekly personal-data report
- **Page:**
  - a headline answer, rows riskiest first, an Evidence link on every count, a legend and a "How we count" note
  - a one-click "Plan Maya's leave"
  - What if becomes "Plan an absence", with a reason field
  - an admin audit log
  - names hidden when what-if is off
  - links to Jira for every work item
  - a confirmation before switching to live data, and "Draft from my data" for the service map
  - background refresh, a partial-read warning, and a re-check of open items as the user
  - deleted items are dropped
- **Docs:** BONUS-MCP.md, MARKETPLACE.md, METHOD.md, a competitor comparison, a 4:15 video script built around a planned parental leave, and an install guide that reaches the demo in two steps.

## Round 2, commit a451c91

| Judge | Tech | Design | Impact | Innovation | Presentation | Mean |
|---|---|---|---|---|---|---|
| 1 | 7.9 | 7.2 | 7.0 | 7.2 | 7.5 | 7.4 |
| 2 | 7.9 | 7.5 | 7.3 | 7.0 | 7.7 | 7.5 |
| 3 | 7.4 | 7.3 | 7.4 | 7.2 | 7.4 | 7.3 |
| **Panel** | **7.73** | **7.33** | **7.23** | **7.13** | **7.53** | **7.40** (+0.37) |

Bonus competitiveness (panel average): Teamwork Graph 7.9, Agents 7.3, MCP 6.2, Marketplace 5.5.

The judges confirmed in code that the round-1 fixes were real. What they raised next:

- **Judge 1:** an orphaned connector validate handler; the agent's confirm-before-create enforced only by the prompt; re-check reads running one after another; no idempotency on create.
- **Judge 2:**
  - Coverage is still passive, with nothing that alerts a manager.
  - The headline flattens different risks.
  - There is no outcome validation.
  - Absences are one person at a time.
  - MCP is just the agent's tools again.
  - The competitor claims have no worked example.
- **Judge 3:**
  - The issue panel shows on every issue.
  - The absence reason is collected but never shown.
  - The plan doesn't show what doing it achieves, and it has no dates.
  - Cells are noisy.
  - Smaller UI issues: two primary buttons, the modal exit animation, a lost toggle, layout jumps.

### Changes after round 2

- **Plan payoff:** each gap shows what its task achieves ("1 person, as practice at first", or "76% of the way; needs real work too"), with a summary and a copyable handover brief.
- **Absences** take several people, a reason and dates. Items are due a week before the start. The issue panel shows only on handover items, through an issue property and a display condition.
- **Nightly alerts:** a comment on one "coverage watch" work item when a lane drops to one person or nobody. There is an admin toggle.
- **The headline** names the worst lanes in words, incidents first.
- **Agent and MCP:** `draft-handover` returns a draft code, and `create-handover-items` refuses if the plan changed since. There is a new `suggest-reviewers` tool for coding agents opening a pull request.
- **Robustness:** re-checks run in parallel. The issue type is looked up once per space. Deleted items are dropped. The dead connector export is gone.
- **`npm run backtest`:** a replay of the sample's incidents, reported honestly in docs/METHOD.md, including what it can't show.

## Round 3, commit 24972f3

| Judge | Tech | Design | Impact | Innovation | Presentation | Mean |
|---|---|---|---|---|---|---|
| 1 | 8.3 | 7.5 | 7.4 | 7.4 | 7.7 | 7.7 |
| 2 | 8.1 | 7.6 | 7.7 | 7.4 | 8.0 | 7.8 |
| 3 | 7.6 | 7.7 | 7.6 | 7.3 | 7.7 | 7.6 |
| **Panel** | **8.00** | **7.60** | **7.57** | **7.37** | **7.80** | **7.67** (+0.27) |

Bonus competitiveness (panel average): Teamwork Graph 8.1, Agents 7.9, MCP 6.8, Marketplace 5.8.

The judges verified the round-2 fixes in code. What they raised next:

- **Judge 1:**
  - The alert baseline moved before posting, so a failed post lost the alert.
  - The nightly job created the watch item as the app, with no fallback.
  - The page's create had no staleness check.
  - A create retried without assignee and due date after any error.
  - What-if responses could arrive out of order, and each run spammed the audit log.
  - The issue trigger fired on every issue update on the site.
- **Judge 2:**
  - Ten closed handover items could farm coverage.
  - Reviewer suggestions loaded the expert the service already depends on.
  - The backtest needed a naive baseline and its "one person" result.
  - The soft ranking in suggestions wasn't disclosed.
  - The README test count was stale.
- **Judge 3:**
  - The docs promised an "Evidence" link the UI doesn't have.
  - "What-if" jargon was left in the copy.
  - The absence tab was blank until someone was picked.
  - The payoff wording was cryptic.
  - Saves gave no feedback.
  - The video's "9 of 11" relied on counting by eye.

### Changes after round 3

- **Alerts:** the baseline moves only after a successful post. Failures show in Settings and retry the next night. The watch item is created as the admin who turns alerts on.
- **Create:**
  - The page sends the plan code, and a stale plan creates nothing.
  - A create retries without assignee or due date only when Jira rejects those fields, and says so.
- **Absence planning:** only the newest result shows. Adjusting the dates updates one audit entry.
- **Trigger:** the issue trigger is filtered to work items labelled `understudy`, with `ignoreSelf`.
- **Practice is capped** at 1 per person and lane. A test shows ten closed tickets don't make an understudy.
- **Reviewer suggestions** pick the qualified person with the least work across the service. For payments-api that's Aiko, not Maya.
- **Backtest:** reports the naive "top handler so far" baseline, which beats Understudy at predicting the next handler (37% against 27%). METHOD.md says plainly that this isn't the question Understudy answers.
- **Evidence window:** opens with "Most often on it: Maya Lindqvist (10 of 14)". The video and the description quote it (corrected in round 4; until then the voiceover still said nine of eleven).
- **Copy:** "absence planning" everywhere, an empty state, "Saved." feedback, plainer payoff text, named table headers, and Close no longer primary.

## Round 4, commit 8343a64: the integrated product

The panel scored the app as deployed and running on a real site: the sample connector loads 410 objects and 12 people into Teamwork Graph with no rejections, and Check sources reads 733 code rows, 45 incidents and 27 document rows back through the saved queries. The judges were told again not to penalize missing material (video, screenshots, listing) or by-hand steps.

| Judge | Tech | Design | Impact | Innovation | Presentation | Mean |
|---|---|---|---|---|---|---|
| 1 | 8.7 | 7.6 | 7.5 | 7.5 | 7.8 | 7.8 |
| 2 | 8.4 | 7.7 | 7.8 | 7.5 | 8.1 | 7.9 |
| 3 | 8.2 | 7.8 | 7.7 | 7.4 | 7.8 | 7.8 |
| **Panel** | **8.43** | **7.70** | **7.67** | **7.47** | **7.90** | **7.83** (+0.16) |

Bonus competitiveness (panel average): Teamwork Graph 8.6, Agents 7.9, MCP 7.0, Marketplace 6.0.

Tech rose most: all three credited the live-graph findings (people as fields, the gateway's naming and page rules, rate-limit handling) and the per-lane source line. What they raised:

- **Judge 1:**
  - One person seen as a code-host user and as an Atlassian account became two people.
  - Absence plans through the agent and MCP weren't audited.
  - Reviewer suggestions ignored the absence-planning switch.
  - Any user could move where alerts go.
  - Live mode never read incidents from the graph.
  - "More next time" was promised, but every read started again from page 1.
- **Judge 2:**
  - The same unsaved cursor.
  - A partial read overwrote the cache, so a skipped query looked like a drop and could raise a false alert.
  - Nightly alerts ran on live data that only refreshes when someone opens the page.
  - Page collaborators got the page's latest edit date, which could even promote practice to full credit.
  - A candidate nobody had worked near was picked alphabetically without saying so.
- **Judge 3:**
  - The title showed twice.
  - Settings showed raw query keys and reason codes.
  - The source line didn't say why docs came from the bundled copy.
  - The agent and skill still said "what-if".
  - The voiceover's "nine of eleven" didn't match the screen's "10 of 14".
  - The install guide missed the connector terms and a space prerequisite.

### Changes after round 4

- **Live reads:**
  - Each query saves its cursor and rows, and the next read resumes there, with unfinished queries going first.
  - A lane whose read was partial keeps the previous read instead of shrinking.
  - People who share an email become one person, keyed by the Atlassian account.
  - Graph incidents fill services without an incident JQL.
  - Collaborators are dated by the page's creation and the last editor by its update.
- **Privacy:**
  - Absence plans through Rovo or MCP (simulate, draft, create, reviewers with someone away) go into the audit log with the asker's account.
  - With absence planning off, reviewer suggestions give a count only.
  - Alerts go to an alert space that only an admin sets, and the watch item is created only by an admin.
- **Alerts:**
  - Lanes with a partial read or no source are left out.
  - On live data older than a day and a half, the nightly job posts one "data is N days old" note instead of drops.
- **Suggestions:** a pick with no exposure to the service is labelled as a default, in the page and the agent.
- **UI and copy:**
  - The app's own title is gone, so the tagline sits beside "Read latest data".
  - Settings names sources in words ("pull requests (authors and reviewers): 733 records") with raw errors behind "Show details for support", for admins.
  - The source line explains the 30-day docs window.
  - The agent says "absence planning", counts as "one person" and "nobody", and has five things it helps with.
  - The OPS-space conversation starter is gone.
- **Docs:** 53 tests; "10 of the last 14" in the video, description and PRD; five actions in RULES.md; the docs window in METHOD.md; settled assumptions removed from the by-hand list; install prerequisites and connector terms.

## Round 5, commit 95b4c38

| Judge | Tech | Design | Impact | Innovation | Presentation | Mean |
|---|---|---|---|---|---|---|
| 1 | 8.9 | 7.8 | 7.6 | 7.5 | 7.9 | 7.9 |
| 2 | 8.5 | 7.8 | 7.9 | 7.5 | 8.2 | 8.0 |
| 3 | 8.3 | 8.0 | 7.8 | 7.4 | 7.9 | 7.9 |
| **Panel** | **8.57** | **7.87** | **7.77** | **7.47** | **8.00** | **7.93** (+0.10) |

Bonus competitiveness (panel average): Teamwork Graph 8.7, Agents 8.0, MCP 7.2, Marketplace 6.2.

All three judges confirmed every round-4 finding fixed in code. The only exception was the sample-mode docs merge, which is disclosed on the page rather than changed. Their new findings were mostly in the new live-read and alert code:

- **Judges 1 and 2:**
  - A drop in a partial lane was filtered out of tonight's alert, but the whole snapshot still became the baseline, so the drop was never reported.
  - Open incidents read from the graph got resolution credit.
  - The Jira incident searches ran one after another outside the time budget, and a cut-short search reported itself complete.
- **Judge 2:**
  - A read in which every query failed still stamped the data as fresh.
  - Untyped work items and loose title matches could be counted as incidents.
  - The resume, partial-lane and alert logic had no tests.
- **Judge 1:**
  - The page's handover plan and create calls weren't audited.
  - The agent labelled MCP calls "through Rovo".
  - Docs drift: document counts, "what-if" in the bonus docs, the PRD's three gaps.
- **Judge 3:**
  - The alert docs still described the old default-space behaviour.
  - Settings showed alerts as on even with no alert space.
  - "What-if" remained in the Marketplace privacy text.
  - The agent opened coverage answers with a raw number.
  - "Saved." appeared only at the top of Settings.

### Changes after round 5

- **Alerts:**
  - Untrusted lanes and cells keep their old baseline (`trustedDiff`), so a drop is reported once it is confirmed rather than lost.
  - Staleness is the oldest lane read in full (`laneReadAt`, `dataAgeDays`), and the "data is old" note is keyed on that time, so it posts once.
- **Live reads:**
  - Jira incident searches run in parallel under a 7-second deadline.
  - A search that fails, times out or hits the cap leaves only that service's incidents partial (`partialCells`), keeping its previous incidents.
  - Graph reads keep their cursor after an error too.
  - In sample mode, a throttled read keeps the last good graph read per lane instead of falling back to the bundled copy.
- **Incidents from the graph:** only subtype `INCIDENT`, matched to services by whole words, with resolution credit only for resolved items.
- **Audit:**
  - The page's handover plan for a person refreshes that person's audit entry.
  - Creating items for a person adds a "created handover items" entry with the count and space.
  - Agent and MCP entries say "through Rovo or MCP".
- **Settings:**
  - "Saved." appears beside the section that changed.
  - A warning appears when alerts are on with no alert space.
  - An admin's first handover space becomes the alert space.
- **Agent:** coverage answers open with "ledger's weakest lane is code: only one person could step in."
- **Tests:** 58. New ones cover resuming from a saved cursor against a fake gateway, the query-to-lane mapping, an alert drop surviving a partial night, a single untrusted cell, and data age.
- **Docs:** the alert space everywhere alerts are described, the absence-planning wording in the bonus and Marketplace docs, 37 document rows, and the built demo's four gaps in the PRD.

## Round 6, commit 0fc0ddb

| Judge | Tech | Design | Impact | Innovation | Presentation | Mean |
|---|---|---|---|---|---|---|
| 1 | 9.0 | 7.9 | 7.7 | 7.5 | 8.0 | 8.0 |
| 2 | 8.6 | 7.9 | 7.9 | 7.5 | 8.3 | 8.0 |
| 3 | 8.5 | 8.1 | 7.8 | 7.4 | 8.0 | 8.0 |
| **Panel** | **8.70** | **7.97** | **7.80** | **7.47** | **8.10** | **8.01** (+0.08) |

Bonus competitiveness (panel average): Teamwork Graph 8.8, Agents 8.1, MCP 7.3, Marketplace 6.3.

Every round-5 finding was confirmed fixed. The gains are shrinking (+0.16, +0.10, +0.08), and Quality of the Idea has held at 7.47 for three rounds. The new findings were edge cases in the partial-read recovery added in rounds 4 and 5:

- **Judges 1 and 2:**
  - A cursor the gateway kept rejecting was retried forever, so its lane stayed partial.
  - Its age then skipped the whole nightly check.
  - A Jira service that failed every night never aged and was never named.
  - The cut-off service ids with `_` or `.` never matched incident titles.
- **Judge 1:**
  - When the graph incidents query was also partial, the per-service Jira carry-over was skipped.
  - In sample mode, partial reads were hidden.
  - The auto-seeded alert space created its watch item as the app.
- **Judge 2:** a busy service hit the 300-issue cap on every read, so its incidents froze at the first read.
- **Judge 3:**
  - Every reload after a create added an audit entry.
  - The created-items audit line repeated itself.
  - Tied weakest lanes read "lane is incidents and docs".
  - The video note was wrong for a site with earlier takes.
  - README's test count was stale.

### Changes after round 6

- **Staleness by part:**
  - Each lane, and each service with its own incident JQL, keeps the time it was last read in full.
  - A part never read in full counts as stale.
  - Stale parts are left out of the nightly check and named once in its comment; fresh parts are still checked (`staleParts`).
- **Cursors:** a throttled page is retried once from its cursor. Any other error, or the same page failing twice, drops the progress and the next read starts at page 1.
- **Jira:**
  - Incident searches are limited to the last 270 days, newest first, so hitting the cap counts as a complete read.
  - Failed services always keep their own previous incidents.
- **Sample mode:** a throttled read keeps the last good lanes and the page says which are partial.
- **Alerts:** whenever an admin creates handover items with no alert space set, that space becomes the alert space and the watch item is created then, as the admin.
- **Audit:** the reload after a create doesn't log again, and created items read "created handover items for Maya Lindqvist (4 items in OPS)".
- **Copy:**
  - "ledger's weakest lanes are code and docs: only one person could step in on each."
  - The partial-data warning names services.
- **Tests:** 61, adding cursor rejection and throttle retries, stale parts by service, and the windowed JQL.

## Round 7, commit 82073bd: scores stable

| Judge | Tech | Design | Impact | Innovation | Presentation | Mean |
|---|---|---|---|---|---|---|
| 1 | 9.1 | 7.9 | 7.7 | 7.5 | 8.0 | 8.0 |
| 2 | 8.7 | 7.9 | 8.0 | 7.5 | 8.3 | 8.1 |
| 3 | 8.6 | 8.2 | 7.9 | 7.4 | 8.1 | 8.0 |
| **Panel** | **8.80** | **8.00** | **7.87** | **7.47** | **8.13** | **8.05** (+0.04) |

Bonus competitiveness (panel average): Teamwork Graph 8.8, Agents 8.1, MCP 7.3, Marketplace 6.3.

The gain fell below 0.05, so the loop stops here. Across rounds 4 to 7 on the integrated product the panel went 7.83, 7.93, 8.01, 8.05. Each round's findings were edge cases in the previous round's fixes. Quality of the Idea held at 7.47 for four rounds: it reflects the concept, which code changes don't move.

Every round-6 finding was confirmed fixed. Round 7 raised:

- **All three judges:** the page's handover plan took an `audit` flag from the browser, so a caller could plan an absence without a log entry.
- **Judges 1 and 2:**
  - Throttles counted toward dropping a cursor, so a long throttle could restart a large query forever.
  - Throttles reported only in the message weren't recognized.
  - A partial graph incidents read could replace fresh Jira incidents.
  - A JQL that was only an ORDER BY became invalid.
- **Judge 2:** the sample-mode partial warning could name a lane that was showing the bundled copy.
- **Judge 3:**
  - The Settings alerts text still described skipping the whole check.
  - The comment said "over a day" instead of a day and a half.
  - Lane-wide stale parts read as a bare key.

### Changes after round 7

- **Audit:** the browser no longer decides. Every plan for a person is logged, and the server folds a repeat (the same person, by the same account, within ten minutes of planning or creating) into a time refresh.
- **Throttles** never drop a cursor: the rows read so far are kept and the next read retries the same page, however long the throttle lasts. They're detected with `isRateLimited`, in the code or the message. Any other error drops the progress.
- **Incidents** carry over per source:
  - Services read from Jira keep their fresh incidents unless their own search failed.
  - Only graph-fed services fall back to the previous graph read.
- **Sample mode:** only lanes shown from the graph can be called partial.
- **Copy:**
  - A filter-less JQL becomes the window alone.
  - Settings says stale lanes and services are left out and named while the rest are still checked.
  - The comment says "a day and a half" and "code, all services".

Checked on the dev site after deploying (2.17.0): the throttle had lifted, and code and incidents were read from Teamwork Graph again. Maya's leave still gives the same four gaps and three runbooks, with incident credit now limited to resolved incidents.

## Round 8, commit 8968f3f: the complete package

The panel judged the full submission for the first time: the Devpost text (docs/SUBMISSION.md), the install guide with screenshots, and docs/VIDEO-SCRIPT.md standing in for the video.

| Judge | Tech | Design | Impact | Innovation | Presentation | Mean |
|---|---|---|---|---|---|---|
| 1 | 9.0 | 8.0 | 7.8 | 7.5 | 8.2 | 8.1 |
| 2 | 8.8 | 8.0 | 7.9 | 7.6 | 8.2 | 8.1 |
| 3 | 8.7 | 8.1 | 7.9 | 7.5 | 8.0 | 8.0 |
| **Panel** | **8.83** | **8.03** | **7.87** | **7.53** | **8.13** | **8.08** (+0.03) |

Bonus competitiveness (panel average): Teamwork Graph 8.6, Agents 8.2, MCP 7.5.

Nothing blocks submission. Findings:

- **All three:** the video never says "Teamwork Graph" (judges 2 and 3), and the coverage screenshot showed a leftover "Changes since" banner (judges 1 and 3).
- **Judge 1:** in live mode the evidence titles come from one user's read and are shown to everyone; handover items created through MCP aren't tracked when the app is also installed in Confluence; the agent write-up overstated how the yes is enforced.
- **Judge 2:** lead with what's new (practice credit, review routing), name a manager's outcome, show that live mode isn't a hardcoded path, and say the MCP test ran on the development install.
- **Judge 3:** a missing space in the issue panel ("such ashandling"), "1 of 15 lanes have" in the gadget, script quotes that didn't match the UI, the README linking internal files, and RULES.md still calling the repo private.

### Changes after round 8

- **UI:** the panel's missing space, and "has" for one lane in the gadget.
- **Screenshot:** the stale banner is cut from docs/img/02-coverage.png.
- **Video script:** the source line and a Teamwork Graph clause at 0:22; the After-the-task quotes now match the UI.
- **Submission:** the tagline and short description lead with earned credit and review routing; one line on the manager's outcome and the quarterly review; live mode drafts the service map; the agent paragraph says exactly what enforces the yes; the MCP test names the development install.
- **Docs:** PRIVACY.md and the known gaps state that live-mode evidence is shared site-wide; BONUS-MCP.md states the two-install limit; README points to the install guide, not internal notes; RULES.md says public and MIT.
