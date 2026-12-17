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
