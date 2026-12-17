# How Understudy is built

Understudy is one Forge app, installed in Jira. It reads people and their work from Teamwork Graph, computes coverage in a Forge function, and writes back only Jira work items. It declares no external hosts, so it runs entirely on Atlassian.

## Data flow

```
Teamwork Graph (saved Cypher, as the user) ─┐
Jira search (live-mode incidents)           ├─► normalize ─► Forge SQL cache ─► coverage engine ─► page, Rovo, snapshots
Bundled Fernhill sample (fallback)          ─┘                                        │
                                                                                      ▼
                                                     Jira work item (handover) ── closed ──► issue trigger ─► recompute
```

Graph reads can only run as a user (Forge cannot read the graph as the app). So the page and the Rovo actions read the graph and cache the normalized result in Forge SQL, and the nightly and event triggers recompute from that cache.

## Modules

| Module | Key | What it does | Requirement |
|---|---|---|---|
| `jira:globalPage` (UI Kit) | `understudy-page` | Coverage map with evidence, what-if, handover plan, settings | FR-2, FR-3, FR-4, FR-7, FR-9 |
| `graph:connector` | `fernhill-sample` | Pushes the fictional sample company into Teamwork Graph when an admin connects it: 12 people (`setUsers`), 5 software services, 5 repositories, 320 pull requests with reviewers, 45 incident work items, 30 documents. No outside calls. | FR-6 |
| `function` + `scheduledTrigger` | `nightly-recompute` | Recomputes coverage daily and stores a snapshot when it changed | FR-5 |
| `trigger` | `handover-item-changed` | On `avi:jira:updated:issue` and `avi:jira:deleted:issue`, if the issue is a handover item, records its close and recomputes | FR-5 |
| `trigger` | `app-lifecycle` | Creates the SQL tables on install and upgrade | |
| `sql` | `main` | Settings, handover items, coverage snapshots (counts only), cached datasets | FR-5, FR-7 |
| `rovo:agent` + 3 `action`s | `understudy-agent` | Answers coverage questions, simulates an absence, drafts a handover, all from the same engine | FR-10 |

## Scopes

| Scope | Why |
|---|---|
| `read:graph:pull-request:external`, `read:graph:repository:external` | Code lane: who authored and reviewed each pull request |
| `read:graph:document:external`, `read:graph:page:confluence` | Docs lane: who created and edited each page |
| `read:graph:work-item:external` | Incidents lane, for the sample's incident work items |
| `read:graph:service:external` | Services in the graph |
| `read:graph:user:atlassian` | People on the other end of each relationship |
| `write:object:jira`, `read:object:jira`, `delete:object:jira` | The connector's ingestion |
| `read:jira-work`, `write:jira-work` | Create handover work items, read their status, search live-mode incidents |
| `read:jira-user` | Names for live-mode people |
| `storage:app` | Connector status in Forge KVS |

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

- weight = the sum over p's contributions of e^(−age in days / 90)
- p counts as an understudy when weight ≥ max(1.5, 0.25 × the lane leader's weight)
- coverage(s) = the smallest understudy count across code, incidents and docs

A person gets one contribution per artifact, dated at their latest touch, so sources that report every edit and sources that report "contributed to" score the same. A closed handover item adds one contribution in its lane.

What-if recomputes without one person and reports the lanes that fall to one or zero, plus pages only they have edited. The handover plan picks, for each gap, a task by lane (shadow an incident, pair-review pull requests, co-edit the runbook). It suggests the person with the most exposure who isn't already an understudy there, and spreads tasks so no one gets more than two.

## Not a hardcoded demo

- **Two data modes.** The sample company (in the graph, with a bundled fallback) and the installing site's own data, both through the same engine.
- **Any person.** What-if works for anyone; nothing about Maya is special-cased.
- **Live recompute.** Scores come from live data after every handover. Closing a work item fires the Jira event trigger, which recomputes and records a snapshot.
- **Stable sample.** The sample is rebased to "now" on every read, so its stories hold however late a judge opens it, while handover items age normally.
- **Tests.** 30 tests cover the scoring rules, the four planted stories, their margins, the trip through the graph format, the connector's object limits, and the agent's answers.

## Privacy by design

No screen ranks people. The map and snapshots hold counts only, and evidence lists artifacts, not scores. Person-level views exist only in what-if (one person, nothing saved) and in each person's own "Your lanes" panel. A Jira admin can turn what-if off for the site, and the Rovo actions respect that switch.
