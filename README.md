# Understudy

A Forge app for Jira that counts, for every service, how many people could step in if one person left. It counts three lanes: code, incidents and docs. Then it turns each gap into handover work. Built for Codegeist 2026 (Apps for Software Teams, with the Teamwork Graph and Agents bonuses).

**Start here:** [docs/TODO-BY-HAND.md](docs/TODO-BY-HAND.md) lists the steps that need your Atlassian login.

## Layout

| Path | What's there |
|---|---|
| `src/engine/` | Scoring, what-if, handover planning, snapshots. Pure JavaScript, no Forge imports. |
| `src/backend/` | Forge SQL storage, Teamwork Graph reads, the sample connector, Jira writes, Rovo actions, and the service layer they share |
| `src/frontend/index.jsx` | The UI Kit global page |
| `src/index.js` | Every Forge function handler named in `manifest.yml` |
| `src/sample/fernhill.data.js` | The fictional Fernhill Payments company (generated; don't edit) |
| `scripts/` | Sample generator, coverage report, bundle and manifest check, query printout |
| `test/` | 30 tests, including the four planted demo stories |
| `docs/` | PRD, install guide, submission write-ups, video script |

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
- [Technology write-up](docs/TECHNOLOGY.md)
- [Teamwork Graph bonus](docs/BONUS-TEAMWORK-GRAPH.md) and [Agents bonus](docs/BONUS-AGENTS.md)
- [Text description](docs/DESCRIPTION.md)
- [Codegeist 2026 rules summary](docs/RULES.md)
- [Video script](docs/VIDEO-SCRIPT.md)
