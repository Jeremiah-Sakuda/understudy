# Understudy

A Forge app for Jira, for engineering managers planning an absence: parental leave, a holiday, an on-call change, a reorg or a departure. It counts, for every service, how many people could step in if one person were away, across three lanes: code, incidents and docs. Then it turns each gap into assigned Jira work. Built for Codegeist 2026 (Apps for Software Teams, entered for the Teamwork Graph, Agents, MCP and Marketplace bonuses).

## Features

- **Coverage map.** A headline ("3 services are one person or less from trouble"), services sorted riskiest first, and an Evidence link on every count that lists the pull requests, incidents and pages behind it.
- **Plan an absence.** Pick a person and an optional reason; the map redraws without them and lists the lanes that fall to one person or nobody, plus pages only they have edited. On the sample, "Plan Maya's leave" does it in one click.
- **Handover plan.** One task per gap with a suggested understudy and mentor, created as Jira work items in one click. Gaps with an open item show as in progress.
- **Practice credit.** A closed handover counts as practice and fades within weeks (30-day decay instead of 90) unless the understudy does real work in that lane, after which it counts in full.
- **Dashboard gadget.** "Understudy coverage" shows the riskiest services and this week's change on any Jira dashboard, counts only.
- **Issue panel.** Each handover work item shows the gap it closes, the understudy, today's count, and Open, Practice or Counts in full.
- **Rovo agent.** Four actions, including a CREATE action that runs only after the user says yes, plus a reusable `service-coverage` skill.
- **MCP.** The same four tools on the Atlassian MCP server for outside agents such as Claude Code, Cursor and VS Code.
- **Privacy.** Counts, never rankings. Absence plans are logged for admins, and an admin can turn absence planning off, which also hides names in the evidence.
- **Two data modes.** A bundled fictional company (Fernhill Payments) that works on install, also loadable into Teamwork Graph by the app's own connector, or the site's own data with a drafted service map.
- **Runs on Atlassian.** No external hosts; everything is stored in Forge SQL and KVS.

**Start here:** [docs/TODO-BY-HAND.md](docs/TODO-BY-HAND.md) lists the steps that need your Atlassian login.

## Layout

| Path | What's there |
|---|---|
| `src/engine/` | Scoring, what-if, handover planning, snapshots. Pure JavaScript, no Forge imports. |
| `src/backend/` | Forge SQL storage, Teamwork Graph reads, the sample connector, Jira writes, Rovo actions, and the service layer they share |
| `src/frontend/index.jsx` | The UI Kit global page |
| `src/frontend/panel.jsx` | The UI Kit issue panel on handover work items |
| `src/frontend/gadget.jsx` | The UI Kit dashboard gadget |
| `skills/service-coverage/SKILL.md` | The Rovo skill, also usable by outside agents over MCP |
| `src/index.js` | Every Forge function handler named in `manifest.yml` |
| `src/sample/fernhill.data.js` | The fictional Fernhill Payments company (generated; don't edit) |
| `scripts/` | Sample generator, coverage report, calibration, bundle and manifest check, query printout |
| `test/` | 33 tests, including the four planted demo stories and practice credit |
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
npm run sample
```
```powershell
npm run queries
```

- `npm test` runs the engine, sample, graph-mapping, connector and agent tests.
- `npm run check` bundles the backend and UI and validates `manifest.yml`.
- `npm run report -- fh-maya` prints the coverage map, then a what-if and handover plan without Maya.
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
- [Things only you can do](docs/TODO-BY-HAND.md)
