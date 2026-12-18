# Understudy

**Know who steps in before someone steps away.**

A Forge app for Jira, for engineering managers planning an absence: parental leave, a holiday, an on-call change, a reorg or a departure. It counts, for every service, how many people could step in if someone were away, across three lanes: code, incidents and docs. Then it turns each gap into assigned Jira work. Built for Codegeist 2026 (Apps for Software Teams, entered for the Teamwork Graph, Agents, MCP and Marketplace bonuses).

## Try it in 30 seconds

1. Install the app on a Jira site (no setup: a fictional sample company is bundled).
2. Open **Apps**, then **Understudy**.
3. Select **Plan Maya's leave**. The map redraws without Maya Lindqvist for six weeks of parental leave, four lanes fall to one person or nobody, and **Plan the handover** turns each gap into a Jira work item.

## Features

- **Coverage map.** A headline that names the worst lanes in words ("payments-api: only one person could take an incident", "fraud-rules: nobody keeps the docs current"), services sorted riskiest first, and every count opens the pull requests, incidents and pages behind it, with who appears most.
- **Plan an absence.** Pick one person or several, with an optional reason and dates. The map redraws without them and lists the lanes that fall to one person or nobody, plus pages only they have edited. With a start date, handover items are due a week before it.
- **Handover plan.** One task per gap with a suggested understudy and mentor. An "After the task" column shows whether the task alone gets that person over the bar or how far it gets them. A handover brief is ready to paste into a page, chat or email, and one click creates the Jira work items. Gaps with an open item show as in progress.
- **Practice credit.** A closed handover counts as practice and fades within weeks (30-day decay instead of 90) unless the understudy does real work in that lane, after which it counts in full.
- **Nightly alerts.** When a lane drops to one person or nobody, the app comments on one "Understudy coverage watch" work item in the alert space, which only a Jira admin can choose. Managers watch that item to get the alert by email. Lanes or services whose last read was partial are left out, and any not read in full for a day and a half are named in the comment instead of reported as drops.
- **Dashboard gadget.** "Understudy coverage" shows the riskiest services and this week's change on any Jira dashboard, counts only.
- **Issue panel.** On handover work items only, it shows the gap the item closes, the understudy, today's count, and Open, Practice or Counts in full.
- **Rovo agent.** Five actions, including reviewer suggestions for a pull request and a CREATE action that runs only after the user says yes and refuses if the plan changed since the draft. Plus a reusable `service-coverage` skill.
- **MCP.** The same five tools on the Atlassian MCP server for outside agents such as Claude Code, Cursor and VS Code. A coding agent can ask who should review its pull request.
- **Privacy.** Counts, never rankings. Absence plans are logged for admins, and an admin can turn absence planning off, which also hides names in the evidence. Stored account IDs are reported weekly to Atlassian's personal data reporting API.
- **Two data modes.** A bundled fictional company (Fernhill Payments) that works on install, also loadable into Teamwork Graph by the app's own connector, or the site's own data with a drafted service map.
- **Runs on Atlassian.** No external hosts; everything is stored in Forge SQL and KVS.

**Start here:** [docs/TODO-BY-HAND.md](docs/TODO-BY-HAND.md) lists the steps that need your Atlassian login.

## Layout

| Path | What's there |
|---|---|
| `src/engine/` | Scoring, what-if, handover planning, reviewer suggestions, snapshots. Pure JavaScript, no Forge imports. |
| `src/backend/` | Forge SQL storage, Teamwork Graph reads, the sample connector, Jira writes, alerts, Rovo actions, and the service layer they share |
| `src/frontend/index.jsx` | The UI Kit global page |
| `src/frontend/panel.jsx` | The UI Kit issue panel on handover work items |
| `src/frontend/gadget.jsx` | The UI Kit dashboard gadget |
| `skills/service-coverage/SKILL.md` | The Rovo skill, also usable by outside agents over MCP |
| `src/index.js` | Every Forge function handler named in `manifest.yml` |
| `src/sample/fernhill.data.js` | The fictional Fernhill Payments company (generated; don't edit) |
| `scripts/` | Sample generator, coverage report, calibration sweep, backtest, bundle and manifest check, query printout |
| `test/` | 61 tests, including the four planted demo stories, practice credit and several people away at once |
| `docs/` | PRD, install guide, submission write-ups, scoring method, Marketplace listing, video script |

## Commands

```powershell
npm test
```
```powershell
npm run check
```
```powershell
npm run report -- fh-maya
```
```powershell
npm run calibrate
```
```powershell
npm run backtest
```
```powershell
npm run sample
```
```powershell
npm run queries
```

- `npm test` runs the engine, sample, graph-mapping, connector and agent tests.
- `npm run check` bundles the backend and UI and validates `manifest.yml`.
- `npm run report -- fh-maya` prints the coverage map, then a what-if and handover plan without Maya.
- `npm run calibrate` tries 48 settings of the three scoring parameters and reports which counts and which of Maya's gaps change.
- `npm run backtest` replays the sample's incidents and checks whether the person who handled each one was already listed. The sample is a designed demo world, so read docs/METHOD.md before reading anything into the numbers.
- `npm run sample` regenerates the sample company from its seed.
- `npm run queries` prints the Teamwork Graph queries to save, and the `forge variables` commands that go with them.

## Deploy

```powershell
npx forge login
```
```powershell
npx forge register
```
```powershell
npx forge deploy
```
```powershell
npx forge install --product jira --site <site>.atlassian.net
```

Then follow [docs/INSTALL.md](docs/INSTALL.md) from step 2.

## Docs

- [PRD](docs/PRD.md)
- [Install guide](docs/INSTALL.md) (goes in the submission)
- [Text description](docs/DESCRIPTION.md)
- [Technology write-up](docs/TECHNOLOGY.md)
- [Scoring method and calibration](docs/METHOD.md)
- Bonus write-ups: [Teamwork Graph](docs/BONUS-TEAMWORK-GRAPH.md), [Agents](docs/BONUS-AGENTS.md), [MCP](docs/BONUS-MCP.md)
- [Marketplace listing kit](docs/MARKETPLACE.md) (for the Marketplace bonus)
- [Codegeist 2026 rules summary](docs/RULES.md)
- [Video script](docs/VIDEO-SCRIPT.md)
- [Simulated judging log](docs/JUDGING.md)
- [Things only you can do](docs/TODO-BY-HAND.md)
