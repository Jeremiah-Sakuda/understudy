# How Understudy is built

Understudy is one Forge app, installed in Jira. It reads people and their work from Teamwork Graph, computes coverage in a Forge function, and writes back only to Jira: handover work items (with an issue property that marks them), and alert comments on one watch item. The same engine serves a Jira page, a dashboard gadget, an issue panel, a Rovo agent and an MCP server. It declares no external hosts, so it runs entirely on Atlassian.

## Data flow

```
Teamwork Graph (saved Cypher, as the user) ─┐
Jira search (live-mode incidents)           ├─► normalize ─► Forge SQL cache ─► coverage engine ─┬─► Jira page, gadget, issue panel
Bundled Fernhill sample (fallback)          ─┘                                        ▲           ├─► Rovo agent (5 actions + skill)
                                                                                      │           ├─► Atlassian MCP server (same 5 tools)
                                                                                      │           ├─► snapshots ("Changes since…")
                                                                                      │           └─► nightly alert comment (as the app)
Jira work item (handover) ─┬─ closed or deleted ─► issue trigger (as the app) ────────┤
                           └─ page load re-checks open items (as the user) ───────────┘
```

Graph reads can only run as a user (Forge can't read the graph as the app). So the page and the Rovo actions read the graph and cache the normalized result in Forge SQL, and the nightly and event triggers recompute from that cache.

## Modules

| Module | Key | What it does | Requirement |
|---|---|---|---|
| `jira:globalPage` (UI Kit) | `understudy-page` | Coverage map with a worded headline and evidence, Plan an absence (one or several people, optional reason and dates), Handover plan with payoff and brief, Settings | FR-2, FR-3, FR-4, FR-7, FR-9 |
| `jira:dashboardGadget` (UI Kit) | `understudy-gadget` | "Understudy coverage": the riskiest services and this week's change, counts only, from cached coverage (no graph call), with a link to the page | FR-2 |
| `jira:issuePanel` (UI Kit) | `understudy-handover-panel` | On a handover work item: the gap it closes, the understudy, today's count for that lane, and Open, Practice or Counts in full. A `displayConditions` `entityPropertyEqualTo` rule shows it only on items with the issue property `understudy.handover` = `true`, which the app sets when it creates them. | FR-4, FR-5 |
| `graph:connector` | `fernhill-sample` | Pushes the fictional sample company into Teamwork Graph when an admin connects it: 12 people (`setUsers`), 5 software services, 5 repositories, 320 pull requests with reviewers, 45 incident work items, 30 documents. No outside calls. | FR-6 |
| `scheduledTrigger` | `nightly-recompute` | Recomputes coverage daily, stores a snapshot when it changed, and posts a coverage alert when a lane dropped to one person or nobody | FR-5 |
| `scheduledTrigger` | `personal-data-report` | Weekly: reports stored account IDs to Atlassian's personal data reporting API, forgets closed accounts and re-reads updated names | Marketplace |
| `trigger` | `handover-item-changed` (filtered to items labelled `understudy`) | On `avi:jira:updated:issue` and `avi:jira:deleted:issue`, if the issue is a handover item, records its close (or drops it if deleted, so the gap can be planned again) and recomputes | FR-5 |
| `trigger` | `app-lifecycle` | Creates and migrates the SQL tables on install and upgrade | |
| `sql` | `main` | Settings (including the alert switch and the watch item key), handover items, coverage snapshots (counts only), cached datasets, the absence-plan log | FR-5, FR-7 |
| `rovo:agent` | `understudy-agent` | Answers coverage questions, plans an absence for one or several people, drafts a handover and creates it after a yes, and suggests pull request reviewers. Five actions and one skill. | FR-10 |
| `action` × 5 | `get-service-coverage`, `simulate-absence`, `draft-handover`, `suggest-reviewers` (GET); `create-handover-items` (CREATE) | The agent's tools, also exposed through MCP | FR-10 |
| `rovo:skill` | `service-coverage` | Reusable instructions (`skills/service-coverage/SKILL.md`, v1.2) that tell any agent which tool to use and the rules. Depends on the five actions. | FR-10 |
| `rovo:mcp` | `understudy-mcp` | Exposes the five actions as tools on the Atlassian MCP server, for outside agents | Bonus |

Thirteen Forge functions back these modules: the page, gadget and panel resolvers, nightly, personal-data report, issue event, lifecycle, connector change, and one per action. The five actions are referenced 15 times in the manifest: by the agent, the skill's dependencies and the MCP server.

## Scopes

| Scope | Why |
|---|---|
| `read:graph:pull-request:external`, `read:graph:repository:external` | Code lane: who authored and reviewed each pull request |
| `read:graph:document:external`, `read:graph:page:confluence` | Docs lane: who created and edited each page |
| `read:graph:work-item:external` | Incidents lane, for the sample's incident work items |
| `read:graph:service:external` | Services in the graph |
| `read:graph:user:atlassian` | People on the other end of each relationship |
| `write:object:jira`, `read:object:jira`, `delete:object:jira` | The connector's ingestion |
| `read:jira-work`, `write:jira-work` | Create handover work items and set their `understudy.handover` property, read their status, search live-mode incidents, list spaces, create the coverage watch item and comment on it |
| `read:jira-user` | Names for live-mode people and for the absence-plan log |
| `report:personal-data` | The weekly report of stored account IDs, so closed accounts are forgotten |
| `storage:app` | Connector status in Forge KVS |

There is no `permissions.external` block: the app makes no calls outside Atlassian.

## Teamwork Graph queries

Each query is saved once against the app and run by key with `customQuery` (as the current user, 25 rows a page, following `pageInfo.endCursor`, operation `Understudy_coverageQuery`). Relationship queries return a person `u` and an artifact `x`. Object queries return only `x`, carry their own field selection, and read people from the object's fields, because for connector data those are fields rather than relationships, and outside users as a relationship's `u` are dropped when an app runs the query.

| Name | Fills | Cypher | People from |
|---|---|---|---|
| `PULL_REQUESTS` | code: authors, reviewers | `MATCH (x:ExternalPullRequest) RETURN x` | `author` (or `createdBy`), `reviewers[].user` |
| `PR_AUTHORS_ATLASSIAN` | code: authors | `MATCH (u:AtlassianUser)-[:atlassian_user_created_pull_requests]->(x:ExternalPullRequest) RETURN u, x` | `u` |
| `DOCUMENTS` | docs: creators, editors | `MATCH (x:ExternalDocument) RETURN x` | `author`; `lastEditor`, `collaborators` |
| `CONFLUENCE_CONTRIBUTORS` | docs: editors | `MATCH (u:AtlassianUser)-[:atlassian_user_contributed_to_confluence_page]->(x:ConfluencePage) RETURN u, x` | `u` |
| `WORK_ITEMS` | incidents | `MATCH (x:ExternalWorkItem) RETURN x` | `assignee` |

Pull request `status` is aliased (`prStatus`) because it is an enum there and a string on work items. If every query fails, Check sources adds one-page probes (Atlassian data only, no user fields, ids only) so the report shows what the gateway objects to.

Artifacts map to services by repository path, Confluence space or service id in their URL, using the service map. Live-mode incidents come from one JQL per service through the Jira REST API, because JSM incidents are native Jira work items.

## The engine

For person p, service s and lane L:

- weight = the sum over p's contributions of e^(−age in days / τ), with τ = 90 days for real work
- p counts as an understudy when weight ≥ max(1.5, 0.25 × the lane leader's weight)
- coverage(s) = the smallest understudy count across code, incidents and docs

A person gets one contribution per artifact, dated at their latest touch, so sources that report every edit and sources that report "contributed to" score the same.

What-if removes one or more people from today's understudies at today's bar, so removing an expert can't lower the bar and make a lane look safer; counts can only fall. It reports the lanes that fall to one or zero, plus pages only the people away have edited. docs/METHOD.md explains why. The handover plan picks, for each gap, a task by lane (shadow an incident, pair-review pull requests, co-edit the runbook). It suggests the person with the most exposure who isn't already an understudy there and isn't away, and spreads tasks so no one gets more than two. A gap that already has an open handover item comes back as in progress, so neither the page nor the agent creates a duplicate.

Each proposal also carries its payoff: the lane's count if the task's one practice contribution is added (`projected`), and how far that gets the candidate toward the bar (`progress`). The page shows it as "After the task": a count, "as practice at first", when the task alone gets the candidate over the bar, otherwise "N% of the way; needs real work too". For Maya, Ben (payments-api incidents) and Tomás (payments-api docs) each add a person in practice; Diego (ledger code, 76%) and Fatima (ledger docs, 67%) need more than one task.

**Reviewer suggestions.** `suggestReviewers` (in `src/engine/reviewers.js`) takes a service's code lane and returns one current understudy to review, the one with the least recent work across the whole service so reviews don't pile onto the person the service already leans on, plus a "learner": the person not yet an understudy with the most code work there (plus a quarter of their incident and docs work in the same service). It estimates how many recent reviews would get them over the bar, counting each review as one fresh contribution. On the sample, for ledger: Maya, the only one, and Diego Alvarez, about 2 recent reviews from becoming a backup. For payments-api, four people know the code, and it picks Aiko Tanaka rather than Maya. People who are away can be left out with `away`. Each review counting as one contribution is an assumption: a rubber-stamp approval counts the same as a careful review.

### Practice credit

A closed handover item adds one contribution in its lane, but as **practice**: it decays with τ = 30 days instead of 90, so a ticket closed with nothing behind it drops out within weeks. If the same person has real work in that service and lane dated after the item was created, the item becomes **evidenced** and ages like any other work. An understudy who qualifies only because of practice is flagged, and each lane reports a `practiceCount`, which the map shows beside the count as "+ N in practice". Colors, the headline and alerts use `sureCount`, which leaves practice out, so a closed ticket never turns a lane green. The issue panel and the handover list show the same state: Open, Practice, or Counts in full. Tests cover both paths. In sample mode, the bundled history is re-dated to today on every read, so it never counts as work done after a handover: there, a closed item stays Practice and fades. Only new work in live data turns practice into full credit.

## Rovo agent, skill and MCP

- **Five actions.** `get-service-coverage` (service), `simulate-absence` (person), `draft-handover` (person, optional), `create-handover-items` (draft code, required; person, Jira space key, reason, from and to dates, optional) and `suggest-reviewers` (service; optionally people who are away). They return plain sentences the agent can quote, and resolve loose input such as "maya" or "Payments API". A `person` can name several people, such as "Maya and Ben" or "Maya, Ben, Diego".
- **The CREATE action is bound to its draft.** `draft-handover` ends with a six-character draft code: an FNV-1a hash of the sorted `gap=candidate` pairs it would create (`planCode` in `src/backend/service.js`). `create-handover-items` requires the code: without one it creates nothing and says to draft first. It recomputes the plan, and if the code no longer matches (someone's work or a work item moved), it creates nothing and returns the new code. So a changed plan can't slip through between the draft and the create step. The yes itself comes from the prompt and Rovo's own confirmation card. It skips gaps already in progress and runs as the user, so Jira's own permissions apply. The agent prompt and the skill both require a draft, the space and an explicit yes before it's called.
- **The skill.** `rovo:skill` `service-coverage` loads `skills/service-coverage/SKILL.md`, written in the Agent Skills format (frontmatter `name`, `description`, `compatibility`, `allowed-tools`, `metadata`). It maps questions to tools and sets five rules. The agent lists it under `skills`, and the same file works with outside agents.
- **MCP.** `rovo:mcp` `understudy-mcp` exposes the same five actions on the Atlassian MCP server at `https://mcp.atlassian.com/forge/884b533a-90bf-4407-a2b5-bfa1d5f67aa6`, with OAuth 2.1. An org or site admin turns the tools on per site. `rovo:mcp` is a Forge Preview feature and needs Rovo on the site. See docs/BONUS-MCP.md.

## Keeping the page fast and correct

- **Paint from cache, refresh in the background.** The page first renders from the Forge SQL cache. If the cache is older than six hours, it reads Teamwork Graph again in the background and repaints, so the first open never waits on the graph.
- **Partial-read flag.** Each graph read has a time budget. If a query runs out of time, the page says which ones are partial and that counts may be low, instead of silently undercounting.
- **User-context reconcile.** The issue trigger reads as the app, which can miss items in spaces the app user can't browse. So each page load also re-checks up to 20 open handover items as the signed-in user, in parallel, so it costs one round trip however many are open. It records any that closed. Only Jira's own delete event removes a record, because Jira gives the same "not found" for items the viewer can't see.
- **Panel only where it belongs.** The issue panel's display condition reads the `understudy.handover` issue property, so Jira doesn't load the panel (or call its resolver) on ordinary work items.
- **Service-map drafting.** In live mode, **Draft from my data** proposes a service map: one service per repository found in pull-request URLs, Confluence spaces whose page titles name the service, and an incident JQL for any Jira space that looks like incidents or ops. The admin checks it, then saves. Switching to live mode asks for confirmation first, because coverage starts empty until a map exists.

## Nightly alerts

The `nightly-recompute` trigger recomputes coverage and diffs it against what the previous alert run saw (its own baseline, kept in settings), not the latest snapshot. Page loads and issue events also take snapshots, so a drop one of them records first is still alerted that night. The first run only sets the baseline. `alertLines` keeps only drops that end at one person or nobody, which includes practice credit fading, and words them, for example:

```
Coverage dropped on 2 lanes:
ledger: only one person now knows the code (was 2 people).
payments-api: nobody left who could take an incident (was one person).
```

`postCoverageAlerts` posts these lines as a comment, as the app, on one "Understudy coverage watch" work item in the alert space. Only a Jira admin can set that space (an admin's first handover space becomes it by default), and the watch item is first created as that admin. If it's deleted, the app creates a new one on first use, looking up the space's work types as the app (the nightly job has no user), and stores its key; if the item is deleted, it creates a new one. Managers watch the item, and Jira's own notifications deliver the alert by email, so the app sends no mail and needs no external host. Alerts are on by default; a Jira admin can turn them off in Settings, **Alerts**. Lanes or services whose last read was partial keep their old baseline, so a drop is reported once it is confirmed, not lost. On live data each lane, and each service with its own incident JQL, keeps the time it was last read in full. Any not read in full for a day and a half is left out of the check and named once in the comment, while the fresh ones are still checked. Incident searches are limited to the last 270 days, newest first, so the 300-issue cap only drops the oldest, lowest-weight incidents.

## Privacy and audit

No screen ranks people. The map and snapshots hold counts only, and evidence lists artifacts, not scores. Person-level views exist only in absence planning (for the people chosen) and in each person's own "Your lanes" panel in live mode. Alerts name services and lanes, not people.

- **Audit log.** Each absence plan is logged in Forge SQL: who ran it, for whom, the reason and dates, and when. Jira admins see the last 20 in Settings. The table keeps the latest 500 entries.
- **One switch.** A Jira admin can turn absence planning off for the site. Then the Plan an absence tab says it's off, the evidence lists show work and roles without names, and the actions answer coverage questions with counts only and decline to plan an absence. The same rules apply through MCP, because MCP calls the same actions.

## Not a hardcoded demo

- **Two data modes.** The sample company (in the graph, with a bundled fallback) and the installing site's own data, both through the same engine.
- **Any person, or several.** Absence planning works for anyone, alone or together; nothing about Maya is special-cased. The "Plan Maya's leave" button only fills in the form (parental leave, starting 21 days from today, for six weeks).
- **Live recompute.** Scores come from live data after every handover. Closing a work item fires the Jira event trigger, which recomputes and records a snapshot.
- **Stable sample.** The sample is rebased to "now" on every read, so its stories hold however late a judge opens it, while handover items age normally.
- **Tests.** 65 tests cover the scoring rules, practice credit, the four planted stories and their margins, several people away at once, the trip through the graph format (with payloads copied from the live Query Builder), one person seen under two identities, partial reads keeping the previous lane, the connector's object limits, service-map drafting, and the agent's answers. `npm run calibrate` sweeps the three scoring parameters and `npm run backtest` replays the sample's incidents; docs/METHOD.md explains the method, its calibration and the limits of a designed sample.
