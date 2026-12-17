# How Understudy is built

Understudy is one Forge app, installed in Jira. It reads people and their work from Teamwork Graph, computes coverage in a Forge function, and writes back only Jira work items. The same engine serves a Jira page, a dashboard gadget, an issue panel, a Rovo agent and an MCP server. It declares no external hosts, so it runs entirely on Atlassian.

## Data flow

```
Teamwork Graph (saved Cypher, as the user) ─┐
Jira search (live-mode incidents)           ├─► normalize ─► Forge SQL cache ─► coverage engine ─┬─► Jira page, gadget, issue panel
Bundled Fernhill sample (fallback)          ─┘                                        ▲           ├─► Rovo agent (4 actions + skill)
                                                                                      │           ├─► Atlassian MCP server (same 4 tools)
                                                                                      │           └─► snapshots ("Changes since…")
Jira work item (handover) ── closed ──► issue trigger (as the app) ───────────────────┤
                         └─ page load re-checks open items (as the user) ─────────────┘
```

Graph reads can only run as a user (Forge can't read the graph as the app). So the page and the Rovo actions read the graph and cache the normalized result in Forge SQL, and the nightly and event triggers recompute from that cache.

## Modules

| Module | Key | What it does | Requirement |
|---|---|---|---|
| `jira:globalPage` (UI Kit) | `understudy-page` | Coverage map with headline and evidence, Plan an absence, Handover plan, Settings | FR-2, FR-3, FR-4, FR-7, FR-9 |
| `jira:dashboardGadget` (UI Kit) | `understudy-gadget` | "Understudy coverage": the riskiest services and this week's change, counts only, from cached coverage (no graph call), with a link to the page | FR-2 |
| `jira:issuePanel` (UI Kit) | `understudy-handover-panel` | On a handover work item: the gap it closes, the understudy, today's count for that lane, and Open, Practice or Counts in full | FR-4, FR-5 |
| `graph:connector` | `fernhill-sample` | Pushes the fictional sample company into Teamwork Graph when an admin connects it: 12 people (`setUsers`), 5 software services, 5 repositories, 320 pull requests with reviewers, 45 incident work items, 30 documents. No outside calls. | FR-6 |
| `scheduledTrigger` | `nightly-recompute` | Recomputes coverage daily and stores a snapshot when it changed | FR-5 |
| `trigger` | `handover-item-changed` | On `avi:jira:updated:issue` and `avi:jira:deleted:issue`, if the issue is a handover item, records its close and recomputes | FR-5 |
| `trigger` | `app-lifecycle` | Creates and migrates the SQL tables on install and upgrade | |
| `sql` | `main` | Settings, handover items, coverage snapshots (counts only), cached datasets, the absence-plan log | FR-5, FR-7 |
| `rovo:agent` | `understudy-agent` | Answers coverage questions, plans an absence, drafts a handover and creates it after a yes. Four actions and one skill. | FR-10 |
| `action` × 4 | `get-service-coverage`, `simulate-absence`, `draft-handover` (GET); `create-handover-items` (CREATE) | The agent's tools, also exposed through MCP | FR-10 |
| `rovo:skill` | `service-coverage` | Reusable instructions (`skills/service-coverage/SKILL.md`) that tell any agent which tool to use and the rules. Depends on the four actions. | FR-10 |
| `rovo:mcp` | `understudy-mcp` | Exposes the four actions as tools on the Atlassian MCP server, for outside agents | Bonus |

Eleven Forge functions back these modules: the page, gadget and panel resolvers, nightly, issue event, lifecycle, connector change, and one per action.

## Scopes

| Scope | Why |
|---|---|
| `read:graph:pull-request:external`, `read:graph:repository:external` | Code lane: who authored and reviewed each pull request |
| `read:graph:document:external`, `read:graph:page:confluence` | Docs lane: who created and edited each page |
| `read:graph:work-item:external` | Incidents lane, for the sample's incident work items |
| `read:graph:service:external` | Services in the graph |
| `read:graph:user:atlassian` | People on the other end of each relationship |
| `write:object:jira`, `read:object:jira`, `delete:object:jira` | The connector's ingestion |
| `read:jira-work`, `write:jira-work` | Create handover work items, read their status, search live-mode incidents, list spaces |
| `read:jira-user` | Names for live-mode people and for the absence-plan log |
| `storage:app` | Connector status in Forge KVS |

There is no `permissions.external` block: the app makes no calls outside Atlassian.

## Teamwork Graph queries

Each query is saved once against the app and run by key with `customQuery` (as the current user, 25 rows a page, following `pageInfo.endCursor`). Each returns a person `u` and an artifact `x`.

| Name | Lane | Cypher |
|---|---|---|
| `PR_AUTHORS` | code | `MATCH (u)-[:external_user_created_external_pull_request]->(x:ExternalPullRequest) RETURN u, x` |
| `PR_AUTHORS_ATLASSIAN` | code | `MATCH (u:AtlassianUser)-[:atlassian_user_created_pull_requests]->(x:ExternalPullRequest) RETURN u, x` |
| `PR_REVIEWERS` | code | `MATCH (u)-[:atlassian_user_reviewed_pull_requests]->(x:ExternalPullRequest) RETURN u, x` |
| `DOC_CREATORS` | docs | `MATCH (u)-[:atlassian_user_created_documents]->(x:ExternalDocument) RETURN u, x` |
| `DOC_EDITORS` | docs | `MATCH (u)-[:atlassian_user_updated_documents]->(x:ExternalDocument) RETURN u, x` |
| `CONFLUENCE_CONTRIBUTORS` | docs | `MATCH (u:AtlassianUser)-[:atlassian_user_contributed_to_confluence_page]->(x:ConfluencePage) RETURN u, x` |
| `WORK_ITEM_ASSIGNEES` | incidents | `MATCH (u)-[:atlassian_user_assigned_work_items]->(x:ExternalWorkItem) RETURN u, x` |

Artifacts map to services by repository path, Confluence space or service id in their URL, using the service map. Live-mode incidents come from one JQL per service through the Jira REST API, because JSM incidents are native Jira work items.

## The engine

For person p, service s and lane L:

- weight = the sum over p's contributions of e^(−age in days / τ), with τ = 90 days for real work
- p counts as an understudy when weight ≥ max(1.5, 0.25 × the lane leader's weight)
- coverage(s) = the smallest understudy count across code, incidents and docs

A person gets one contribution per artifact, dated at their latest touch, so sources that report every edit and sources that report "contributed to" score the same.

What-if removes one person from today's understudies at today's bar, so removing an expert can't lower the bar and make a lane look safer; counts can only fall. It reports the lanes that fall to one or zero, plus pages only they have edited. docs/METHOD.md explains why. The handover plan picks, for each gap, a task by lane (shadow an incident, pair-review pull requests, co-edit the runbook). It suggests the person with the most exposure who isn't already an understudy there, and spreads tasks so no one gets more than two. A gap that already has an open handover item comes back as in progress, so neither the page nor the agent creates a duplicate.

### Practice credit

A closed handover item adds one contribution in its lane, but as **practice**: it decays with τ = 30 days instead of 90, so a ticket closed with nothing behind it drops out within weeks. If the same person has real work in that service and lane dated after the item was created, the item becomes **evidenced** and ages like any other work. An understudy who qualifies only because of practice is flagged, and each lane reports a `practiceCount`, which the map shows as "N in practice". The issue panel and the handover list show the same state: Open, Practice, or Counts in full. Tests cover both paths.

## Rovo agent, skill and MCP

- **Four actions.** `get-service-coverage` (service), `simulate-absence` (person), `draft-handover` (person, optional) and `create-handover-items` (person and Jira space key, both optional). They return plain sentences the agent can quote, and resolve loose input such as "maya" or "Payments API".
- **The CREATE action** recomputes the plan itself and creates exactly what the draft showed, skipping gaps already in progress. It runs as the user, so Jira's own permissions apply. The agent prompt and the skill both require a draft, the space and an explicit yes before it's called.
- **The skill.** `rovo:skill` `service-coverage` loads `skills/service-coverage/SKILL.md`, written in the Agent Skills format (frontmatter `name`, `description`, `compatibility`, `allowed-tools`, `metadata`). It maps questions to tools and sets five rules. The agent lists it under `skills`, and the same file works with outside agents.
- **MCP.** `rovo:mcp` `understudy-mcp` exposes the same four actions on the Atlassian MCP server at `https://mcp.atlassian.com/forge/<appId>`, with OAuth 2.1. An org or site admin turns the tools on per site. `rovo:mcp` is a Forge Preview feature and needs Rovo on the site. See docs/BONUS-MCP.md.

## Keeping the page fast and correct

- **Paint from cache, refresh in the background.** The page first renders from the Forge SQL cache. If the cache is older than six hours, it reads Teamwork Graph again in the background and repaints, so the first open never waits on the graph.
- **Partial-read flag.** Each graph read has a time budget. If a query runs out of time, the page says which ones are partial and that counts may be low, instead of silently undercounting.
- **User-context reconcile.** The issue trigger reads as the app, which can miss items in spaces the app user can't browse. So each page load also re-checks up to 20 open handover items as the signed-in user, and records any that closed.
- **Service-map drafting.** In live mode, **Draft from my data** proposes a service map: one service per repository found in pull-request URLs, Confluence spaces whose page titles name the service, and an incident JQL for any Jira space that looks like incidents or ops. The admin checks it, then saves. Switching to live mode asks for confirmation first, because coverage starts empty until a map exists.

## Privacy and audit

No screen ranks people. The map and snapshots hold counts only, and evidence lists artifacts, not scores. Person-level views exist only in absence planning (one person at a time) and in each person's own "Your lanes" panel in live mode.

- **Audit log.** Each absence plan is logged in Forge SQL: who ran it, for whom, the reason and when. Jira admins see the last 20 in Settings. The table keeps the latest 500 entries.
- **One switch.** A Jira admin can turn absence planning off for the site. Then the Plan an absence tab says it's off, the evidence lists show work and roles without names, and the actions answer coverage questions with counts only and decline to plan an absence. The same rules apply through MCP, because MCP calls the same actions.

## Not a hardcoded demo

- **Two data modes.** The sample company (in the graph, with a bundled fallback) and the installing site's own data, both through the same engine.
- **Any person.** Absence planning works for anyone; nothing about Maya is special-cased. The "Plan Maya's leave" button only fills in the form.
- **Live recompute.** Scores come from live data after every handover. Closing a work item fires the Jira event trigger, which recomputes and records a snapshot.
- **Stable sample.** The sample is rebased to "now" on every read, so its stories hold however late a judge opens it, while handover items age normally.
- **Tests.** 33 tests cover the scoring rules, practice credit, the four planted stories and their margins, the trip through the graph format, the connector's object limits, service-map drafting, and the agent's answers. docs/METHOD.md explains the scoring method and its calibration.
