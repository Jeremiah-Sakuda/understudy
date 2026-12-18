# Understudy PRD

Dec 17, 2026 · Jeremiah Somoine

## Summary

Understudy is a Forge app for Jira that counts, for every service, how many people could step in if one person left, then turns each gap into handover work before an outage exposes it. It enters Apps for Software Teams, aims at the Teamwork Graph bonus first and Agents second, and runs entirely on Atlassian with no hosted backend.

- **Tagline:** Know who steps in before someone steps away.
- **Core loop:** see coverage, simulate an absence, assign understudies, watch coverage rise.
- **Why it's different:** coverage counts three kinds of knowledge per service: changing the code, running it during an incident, and explaining it in docs. Existing tools measure only the first.
- **Platform:** Teamwork Graph API reads (in Preview since 15 Oct 2026), a graph:connector that loads a sample company, a Jira global page, and a Rovo agent that adds to the core loop without being required by it.
- **Prize math:** one submission can win one grand prize and one bonus. Entering two bonuses raises the odds of winning one.

## Rules to requirements

Every product decision below traces to a line in the official rules. Two rules shape the build more than the rest: judges must be able to install and run the app from a link, and Technological Implementation breaks ties.

| Rule or criterion | What it asks | Understudy's answer |
|---|---|---|
| Stage One (pass/fail) | Fits the theme and reasonably applies the featured APIs | Teamwork Graph is the core read path. The write-up names every module, scope and query. |
| What to create | A Forge app using at least one of Jira, Confluence, JSM, Bitbucket, Teamwork Graph, Rovo | Installs into Jira. Reads Jira, JSM, Confluence and Bitbucket data through Teamwork Graph. Optional Rovo agent. |
| Functionality | Installs in a judge's test environment by link, runs consistently, works as the video shows | Production deploy shared to anyone with the link. The sample company loads from inside the app. The core loop works on sites without Rovo. |
| Judging period | Judges test from Jan 5 to Feb 3, 2027 | No external server to keep alive. Production frozen after submission except fixes. Weekly smoke test through Feb 3. |
| Setup instructions | Detailed steps for every configuration | A one-page install guide with the exact Connections path for the connector and the first screen to open. |
| Video | Under 5 minutes, public on YouTube, shows the app working, no third-party trademarks or copyrighted music | A 4:40 script, a fictional company and people, no outside logos, no music. |
| Original and new | Built during the submission period | Fresh repo, first commit Dec 17, 2026. |
| Third-party data | Entrant must be authorized to use it | Synthetic sample data only. No third-party API calls. |
| Category and bonuses | Pick one category and any bonuses, with a write-up per bonus | Software Teams. Teamwork Graph and Agents bonuses, with a write-up for each. |
| Technological Implementation (first tie-breaker) | A real, non-trivial build, not a single hardcoded demo path | Two data modes (sample company and the judge's own site), what-if on any person, scores recomputed from live data after every handover. |
| Design | A complete, coherent product | One vocabulary (understudy, coverage) across the map, what-if and handover. Real empty states and a first-run screen. |
| Potential Impact | A specific case for a real audience, shown working | Named persona, sourced numbers, and a demo that ends with coverage rising from one person to two. |
| Innovation | Differs from existing concepts | Coverage spans incidents and docs as well as code, where the closest tool (CodeScene) reads code authorship. |
| Presentation | Clear end-to-end demo: problem, audience, why it matters | The script opens on a resignation, then shows the whole loop in order. |
| Participation prize | Swag for the first 300 eligible submissions | Submit a complete entry on Dec 21, then keep refining until the deadline. |
| Deadline | Dec 22, 2026, 12:00 pm PT (3:00 pm ET) | Final edits done by the morning of Dec 22. |

## Problem and users

When someone leaves, a team loses whatever only that person knew, and most teams discover the gap during the next incident. Nothing in Jira today shows a manager, service by service, who else could step in.

### How common it is

- Panopto's survey of 1,000+ US workers found that 42% of role knowledge is held by that worker alone, and it priced poor knowledge sharing at $47M a year for a large US company (Panopto, HR Dive). It's an older vendor survey, so the pitch treats it as directional.
- Across 133 popular GitHub applications, 34% had a truck factor of one and another 31% a truck factor of two (Avelino et al., ICPC 2016).
- CodeScene's documentation says many codebases depend on just two or three developers (CodeScene terminology).

### Who it's for

| Person | Moment that triggers use | What they need from Understudy |
|---|---|---|
| Engineering manager (primary), 8 to 15 engineers, owns 3 to 6 services | A resignation, a parental leave, a reorg, an on-call rotation change | Which services lose their only expert, and a handover plan they can assign today |
| Senior engineer | Planning a vacation, or tired of being the only pager for one system | The areas only they cover, and who to pull in |
| Platform or SRE lead | Quarterly reliability review | Coverage across all services, with the weakest lane per service |

Demo persona: Priya, engineering manager at Fernhill Payments (fictional). Maya, her senior engineer, has just given two weeks' notice.

## Product

The core loop is four steps a manager finishes in one sitting: see coverage, simulate an absence, assign understudies, then watch coverage rise as the work closes.

1. **See coverage.** A map lists every service with three lanes. Each lane shows how many people count as understudies, flagged at zero or one.
2. **Simulate an absence.** Pick a person. The map redraws without them and lists the lanes that fall to zero or one.
3. **Assign understudies.** For each gap, Understudy proposes a concrete task and the best candidate, then creates the Jira work items in one click.
4. **Watch coverage rise.** A closed handover item counts as real exposure, so coverage updates as soon as the work is done.

### Three lanes of knowledge

| Lane | Counts as a contribution | Source |
|---|---|---|
| Code | Authored or reviewed a pull request to a repo mapped to the service | Teamwork Graph pull requests |
| Incidents | Assigned to or resolved an incident on the service, or wrote its post-incident review | JSM incidents linked to the service |
| Docs | Created or edited a page mapped to the service (runbook, architecture, onboarding) | Confluence pages |

### Scoring

A person counts as an understudy in a lane once their recent work there clears two bars: roughly two contributions in the last quarter, and at least a quarter of the lane leader's weight. A service's coverage is its weakest lane.

```
w(p,s,L)    = Σ over c in C(p,s,L) of e^(−Δt_c / 90)
u(s,L)      = |{ p : w(p,s,L) ≥ max(1.5, 0.25 · max_q w(q,s,L)) }|
coverage(s) = min over L of u(s,L)
```

Here Δt is a contribution's age in days, and L ranges over code, incidents and docs. A closed handover item adds one contribution in its lane. The thresholds are starting values to tune on the sample company.

## Functional requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-1 | Coverage engine: per service and lane, count understudies from Teamwork Graph data using the scoring above | Must |
| FR-2 | Coverage map (Jira global page): services by lanes, zero and one flagged; a click on a cell shows the evidence, linked to each PR, incident and page | Must |
| FR-3 | What-if: pick any person and see which lanes fall to zero or one, plus pages only they have edited | Must |
| FR-4 | Handover plan: per gap, propose a task (shadow the next incident, pair-review the next PR, co-edit the runbook) and a candidate, then create the Jira work items in one click | Must |
| FR-5 | Recompute nightly and on Jira issue events, and show the change since the last snapshot | Must |
| FR-6 | Sample company: the connector loads a fictional company, with a preset service map, when an admin connects it | Must |
| FR-7 | Privacy rules: no leaderboard of people; person-level numbers only in what-if and in a person's own view; an admin setting turns what-if off | Must |
| FR-8 | Live mode: run the same engine on the installing site's own data | Should |
| FR-9 | Service map editor: map repos, JSM services and Confluence spaces or labels to services in settings | Should |
| FR-10 | Rovo agent with actions that answer coverage questions, simulate an absence and draft a handover | Should |
| FR-11 | rovo:mcp tools so outside coding agents can ask who covers a service | Stretch |

## Architecture on Forge

Understudy is one Forge app installed in Jira that reads the Teamwork Graph, computes coverage in a Forge function, and writes back only Jira work items. It declares no external hosts, which matches Atlassian's advice to build graph apps as Runs on Atlassian; Atlassian plans controls that stop graph data leaving the platform (limitations).

Data flows one way, from the graph through the engine to snapshots, and the only write path is a handover work item in Jira, whose closing reruns the engine.

### Modules

| Module | Job |
|---|---|
| jira:globalPage (UI Kit) | Coverage map, what-if and handover plan |
| graph:connector | Loads the sample company: people, services, repos, PRs, incidents, pages |
| function + scheduledTrigger | Coverage engine, nightly |
| trigger on Jira issue events | Recompute when a handover item changes |
| Forge SQL | Coverage snapshots, service map, settings |
| rovo:agent + action | Optional agent for coverage questions, what-if and handover drafts |
| rovo:mcp | Stretch: who-covers tools for outside coding agents |

Scopes: the granular `read:graph:<object>:<product>` scopes for each object queried, which the API now requires (changelog); `write:object:jira`, `read:object:jira` and `delete:object:jira` for the connector; `read:jira-work` and `write:jira-work` for handover items; `storage:app`.

### Graph reads per lane

| Lane | Relationships and fields | Note |
|---|---|---|
| Code | external_user_created_external_pull_request, atlassian_user_reviewed_pull_requests, external_service_links_external_pull_request | Pull request createdBy is the fallback if traversal misses ingested authors |
| Incidents | jsm_incident_links_external_service, atlassian_user_assigned_jira_work_item | Assignment is a permanent (canonical) relationship |
| Docs | atlassian_user_contributed_to_confluence_page, plus lastEditor and owners on ingested documents | Confluence contributions are canonical |
| Avoid | atlassian_user_contributed_to_jira_work_item | An activity relationship that expires after 30 days |

Object types and relationships come from the relationship reference and the ingested-data mapping. Which ingested fields carry people is confirmed in spike 2.

## Sample company and judge setup

A judge's fresh site has one user, so every service would show a single understudy. The fix is a fictional company that arrives through the app's own graph:connector, with its own people, so judges see the full story within minutes of installing and the connector itself becomes part of the Teamwork Graph story.

### Fernhill Payments (fictional)

- 12 people, 5 services, 180 days of history: about 320 pull requests with reviews, 45 incidents with post-incident reviews, and 30 Confluence-style pages.
- Generated by a seeded script so every install gets identical data. The JSON ships inside the app; nothing is fetched from outside.
- Four planted stories drive the demo:

| Service | Code | Incidents | Docs | Story |
|---|---|---|---|---|
| payments-api | 4 | 1 | 2 | Maya was on 10 of the last 14 incidents |
| ledger | 1 | 2 | 1 | Maya authored or reviewed nearly every PR |
| fraud-rules | 3 | 2 | 0 | No runbook anyone has touched in 90 days |
| notifications | 3 | 3 | 2 | Healthy control case |
| onboarding-web | 4 | 2 | 3 | Healthy control case |

With Maya removed in absence planning, four lanes fall to one person or nobody (ledger code and docs, payments-api incidents and docs), and three runbooks have no other editor. (The PRD's first draft had three gaps; the built sample has four.)

### Judge setup (goes into the install guide, with screenshots)

1. Open the install link, pick a Jira site, and approve. Apps that request Teamwork Graph scopes need an organization admin to install them (limitations); whoever created a test site is normally its org admin.
2. In Atlassian Administration, go to Apps, select the site, then Connected apps, then View app details for Understudy. Open the Connections tab and select Connect under Teamwork Graph connectors (connector tutorial). Name it "Fernhill sample" and select Connect.
3. Open Jira, then Apps, then Understudy. A loading state shows ingestion progress (time to be measured in the day-one spike).
4. Optional: on a site with Rovo, open Rovo Chat and choose the Understudy agent.
5. Optional: switch on live mode in settings to run the same engine on the site's own data.

Before submitting, run this exact guide twice and time it: on your Forge demo site after a full uninstall (each developer gets only one), and on a free developer site, which has no Rovo.

**What judges probably run.** The official resources page points every entrant to a provisioned demo site: Jira, Confluence, JSM and Rovo Enterprise with seeded demo data, active for 90 days (resources, demo sites). Judges plausibly test on the same kind of site, though the rules never say so. That makes the Rovo agent more likely to be tested, and it makes the seeded data worth checking as a second source for live mode (spike 4).

## Demo video script

The video runs 4:40 and follows Priya through one sitting, from Maya's resignation to coverage rising, so the Presentation criterion's three questions (what problem, for whom, why it matters) are answered in the first 50 seconds. Record on the Forge demo site the official resources page sets up for every entrant, which comes with Rovo; free developer sites reportedly lack Rovo Chat and agents (community thread).

| Time | On screen | Voiceover gist |
|---|---|---|
| 0:00 to 0:25 | Maya's resignation note, then Priya's Jira | Maya leaves in two weeks. Priya knows her tickets, not what only Maya knows. |
| 0:25 to 0:50 | One card with two numbers (42% of role knowledge held by one person; 34% of popular projects with a truck factor of one) | This is normal, and teams find out during the next outage. |
| 0:50 to 1:40 | Coverage map: payments-api shows 4 on code, 1 on incidents. Click the cell to see the evidence. | Understudy counts who could step in, per service, across code, incidents and docs, from the Teamwork Graph. |
| 1:40 to 2:30 | Plan Maya's leave: four lanes fall to one person or nobody; three runbooks have no other editor | Gaps no code-only tool would show together. |
| 2:30 to 3:20 | Handover plan: four proposed tasks with candidates, created as Jira work items in one click | The fix is concrete work, assigned today. |
| 3:20 to 3:50 | Two items closed; coverage for payments-api incidents moves from 1 to 2 | Coverage is computed live, not drawn on a slide. |
| 3:50 to 4:20 | Rovo Chat: "Who could cover ledger next week?" then "Draft a handover for Maya" | The same engine answers in chat for anyone with Rovo. |
| 4:20 to 4:40 | One architecture frame, then the tagline | Built on Teamwork Graph, runs entirely on Atlassian. Know who steps in before someone steps away. |

No music, fictional names only, and no third-party logos anywhere in the frame.

## Build plan

The build runs five days, Dec 17 to 21, and leaves Dec 22 for fixes only, because a complete entry on Dec 21 protects the participation prize and leaves room for a bad install test. Each day ends on a checkpoint; a missed checkpoint triggers the next cut on the list below, never a later day.

### Done when

1. Dec 17: all four spikes pass or have a chosen fallback; Forge demo site provisioned; manifest skeleton deployed.
2. Dec 18: sample company generated and ingested; the engine scores all five services and reproduces the four planted stories.
3. Dec 19: the global page shows the map, evidence, what-if and one-click handover; Jira issue events trigger a recompute.
4. Dec 20: the Rovo agent answers three test questions; live mode runs; production deploy shared; the install guide passes on a clean site.
5. Dec 21: video public on YouTube; write-ups done; complete entry submitted.
6. Dec 22: fixes only, final edits before 12:00 pm PT.

### Cut list, first to go at the top

1. rovo:mcp tools
2. Marketplace listing
3. Service map editor (the preset stays)
4. Rovo agent
5. Live mode

Never cut: graph reads, the sample connector, the map, what-if, handover creation and recompute. Those six are the product.

## Risks and day-one spikes

Four unknowns could change the build, so each gets a spike on Dec 17 before any feature work. Blockers go to the Atlassian developer community under the codegeist-2026 tag. Every risk has a fallback that keeps the core loop running.

### Day-one spikes

1. **Graph on a plain site.** Install a hello-world app with Teamwork Graph scopes on a free developer site and run one Cypher query. Confirms the core read path works where Rovo is absent.
2. **People on ingested objects.** Ingest three pull requests with different authors and a reviewer, then read them back through the API. Confirms the engine can see who did the work on sample data.
3. **Connector with bundled data.** Create a connection whose validation calls nothing external, and push the sample company when the connection is created. Confirms judges never depend on a server of mine.
4. **What the demo site already holds.** On the provisioned demo site, list the seeded people, projects, JSM incidents and Confluence pages, then run the engine's queries against them. If the seed has several people and real history, live mode becomes a demo beat on the judges' own kind of site.

### Risk register

| Risk | Why it matters | Fallback |
|---|---|---|
| Graph API fails on a judge site without Rovo or on a free plan | The core read path | A REST adapter reads Jira and Confluence directly for live mode; the sample company runs through the same engine from app storage, labeled as such |
| Ingested objects don't expose their authors | Coverage needs people | Store author IDs in Forge SQL at ingest time and join there |
| Connector setup fails or confuses judges | Stage One depends on a working install | A "Load sample company" button in settings runs the same ingest code |
| Rovo missing on judge sites | The rules never promise Rovo on judge sites, though the official setup includes it | The core loop never needs Rovo; the agent is shown in the video and marked optional |
| Jira contribution links expire after 30 days | Shallow history (relationship docs) | Use permanent relationships and object fields, plus Jira change history |
| Graph API changes during judging | Preview, with one month's notice of breaking changes (changelog) | Watch the changelog and smoke test weekly through Feb 3, 2027 |
| Reads as employee surveillance | Hurts Impact and Design scores | Service-first screens, no leaderboard, self view, an admin switch for what-if, and a line in the video saying so |
| Marketplace bonus conflicts with the install link | Apps submitted for listing can't be shared by link without a separate unlicensed copy (distribution docs) | Skip that bonus, or list a second app ID after the judge link is set |
| Crowded category | Software Teams likely draws the most entries | Lead with incidents and runbooks, where code-only tools are blind |

## Submission checklist

Every box below maps to a requirement in the rules; an unchecked box on Dec 22 is a reason to cut scope, not to skip the item.

- [ ] Production deploy, Distribution set to Sharing, install link copied
- [ ] Install guide run end to end on the demo site after a full uninstall and on a free developer site, with timings
- [ ] Install guide in the submission, with the Connections path and screenshots
- [ ] Video under 5:00, public on YouTube, no music, fictional names, no outside logos
- [ ] Text description: what it does, who it's for, the sourced numbers
- [ ] Technology write-up: every Forge module, scope and Teamwork Graph query, and how each meets the requirement
- [ ] Category set to Apps for Software Teams
- [ ] Bonuses selected (Teamwork Graph, Agents), each with its own write-up
- [ ] Complete entry submitted on Dec 21 for the participation prize, edits finished before Dec 22, 12:00 pm PT
- [ ] After submitting: production frozen except fixes, weekly smoke test through Feb 3, 2027

## Sources

- Codegeist 2026 official rules
- Codegeist 2026 resources
- Provision a demo development site
- Teamwork Graph changelog (API in Preview, 15 Oct 2026)
- Teamwork Graph limitations and considerations
- Build a Teamwork Graph connector
- Call the Teamwork Graph API
- Connector object types
- Querying ingested data
- Relationship types
- Distribute your apps
- Rovo on free developer sites, Codegeist 2026 thread
- Panopto Workplace Knowledge and Productivity Report
- Avelino et al., Truck Factor of popular GitHub applications
- CodeScene off-boarding simulation

## Build notes (added Dec 17)

What the docs said that changed the build from the plan above:

- **Graph reads run only as the user.** Forge can't read Teamwork Graph as the app, so the nightly and event triggers recompute from a Forge SQL cache that the page and Rovo actions fill.
- **New apps can't send raw Cypher.** Each query is saved once against the app, and the app runs it by key (`customQuery`). The keys live in Forge environment variables.
- **No connector object type for incidents.** Sample incidents go in as work items with subtype `incident`. Live-mode incidents come from JQL, because JSM incidents are native Jira.
- **UI Kit, not Custom UI.** The page uses Atlassian's components, so it matches Jira and needs no build step.
