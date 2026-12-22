# Devpost submission draft

Text for each field of the Codegeist 2026 form (codegeist2026.devpost.com), ready to paste. Fields marked **you** need your own answer or a value only you have. Submit before **Dec 22, 2026, 12:00 pm PT**; you can keep editing until then.

## Basics

| Field | Value |
|---|---|
| Project name | Understudy |
| Tagline (elevator pitch) | Know who steps in before someone steps away. Coverage per service across code, incidents and docs, turned into Jira handover work that only counts once real work follows. |
| Category | Apps for Software Teams |
| Bonus prizes | Best apps with Teamwork Graph integration; Best Agents (Rovo/Assignable); Best app with Atlassian MCP. Not Marketplace. |
| App ID | `884b533a-90bf-4407-a2b5-bfa1d5f67aa6` (full ARI `ari:cloud:ecosystem::app/884b533a-90bf-4407-a2b5-bfa1d5f67aa6`) |
| Installation link | The link in docs/INSTALL.md, step 1 (production, Jira) |
| Code repository | https://github.com/Jeremiah-Sakuda/understudy (public, MIT) |
| Demo video | **you**: the YouTube link, set to Public |
| Project start date | Dec 17, 2026 (first commit) |
| Built with | forge, ui-kit, jira, teamwork-graph, rovo, mcp, forge-sql, javascript, node.js |
| Setup instructions | Paste docs/INSTALL.md, or link it: https://github.com/Jeremiah-Sakuda/understudy/blob/main/docs/INSTALL.md |
| Teammates | **you**: none, unless you invite someone |

## Why this category (short explanation)

> Apps for Software Teams asks for context that helps dev teams ship with confidence. The most common way a team loses that confidence is quiet: the one person who knows a service goes on leave, and the gap shows up during the next incident. Understudy gives engineering managers that context per service, across code, incidents and docs, and turns each gap into assigned Jira work before the absence starts. It also meets the team where it ships: a reviewer suggestion that grows coverage, in Jira, in Rovo, and in coding agents through MCP.

## Description

Paste docs/STORY.md as the main description ("About the project"). It tells the story first and follows Devpost's usual headings.

docs/DESCRIPTION.md is the detailed reference, for judges who want more. It covers what it does, the five-step core loop, practice credit, where it runs (page, gadget, issue panel, Rovo agent, MCP, skill), who it's for, why it matters, how it differs, Teamwork Graph and privacy.

If the form has a length limit, use this shorter version:

> **Understudy** is a Jira app that answers one question for engineering managers: if this person were away, who else could step in, service by service?
>
> Two things set it apart. **Credit is earned, not filed:** a closed handover ticket counts only as practice and fades unless real work in that lane follows. **Review grows coverage:** for a pull request, it suggests one reviewer who knows the code and the person closest to becoming a backup.
>
> It reads who recently did the work in three lanes, code (pull requests and reviews), incidents and docs, through Teamwork Graph, and shows each service's weakest lane in words: "payments-api: only one person could take an incident". A code-only bus-factor view would call payments-api safe (4 people know the code); Understudy shows its incident lane rests on Maya.
>
> **The core loop, in one sitting:** see coverage; plan an absence (one or several people, a reason and dates); get one concrete task per gap with a suggested understudy and mentor; create them as Jira work items in one click; watch coverage rise as items close. A closed handover counts only as *practice*, which fades within weeks unless real work in that lane follows, so closing a ticket can't fake knowledge. Each night Understudy comments on a watch item if any lane drops to one person or nobody.
>
> **Where it runs:** a Jira page, a dashboard gadget, a panel on each handover item, a Rovo agent that can draft and (after a yes) create the handover, and the same five tools for Claude Code, Cursor and VS Code through the Atlassian MCP server. A published skill teaches any agent the rules: a tool call for every fact, never rank people, ask before creating.
>
> **Works on install.** A fictional 12-person company ships inside the app, so a judge's empty site shows a real map in two clicks. A Teamwork Graph connector can push the same company into the graph. Live mode reads the site's own repositories, pages and incidents, and drafts the service map from them.
>
> **What changes for a manager:** a handover that used to be a hallway conversation becomes four tracked work items, due a week before the leave, and the map shows whether they worked. Platform and SRE leads can run the same view across every service as a quarterly reliability review.
>
> **Privacy by design.** Counts per service, never a ranking of people. Absence planning is logged for admins and can be turned off site-wide. It declares no external hosts: everything runs on Atlassian.

## How it meets the technology requirement

> Understudy is a single Forge app that runs entirely on Atlassian (Runs on Atlassian eligible; no external hosts). It uses UI Kit for a `jira:globalPage`, a `jira:dashboardGadget` and a `jira:issuePanel`; Forge SQL for its cache, snapshots and audit log; a `graph:connector` and the Teamwork Graph API for its reads; `rovo:agent`, `action` and `rovo:skill` modules for the agent; `rovo:mcp` for the MCP server; a Jira issue `trigger`; and two `scheduledTrigger`s. docs/TECHNOLOGY.md lists every module, scope and query.

## Bonus write-ups

Paste or link each file. One-paragraph versions, if the form wants short text:

**Teamwork Graph** (docs/BONUS-TEAMWORK-GRAPH.md)

> Teamwork Graph is Understudy's main read path and how its sample company arrives. Three saved Cypher queries, run as the signed-in user with granular `read:graph:*` scopes, read pull request authors and reviewers, document editors and Confluence contributors, and incident assignees: the one API that links a person to work across a code host, docs and Jira. A `graph:connector` pushes a fictional 12-person company (410 objects) into the graph so a fresh site has real data. The write-up also covers what we learned on a live site: reviewers and editors come back as fields rather than relationships, and documents older than about 30 days drop out, so the app says which lanes came from the graph.

**Agents** (docs/BONUS-AGENTS.md)

> The Understudy Rovo agent answers coverage questions in chat and acts on them: it drafts a handover, asks which Jira space, and is instructed to create the work items only after the user says yes, and Rovo shows its own confirmation before the CREATE action runs. The create step takes the draft's code and recomputes the plan, so if anything changed since the draft, it creates nothing. It has five actions (four reads and one CREATE) and a `service-coverage` skill, and other agents can reuse both. Several people can be away at once ("Maya and Ben"). It never ranks people, and with absence planning turned off it answers in counts only.

**MCP** (docs/BONUS-MCP.md)

> The same five tools are exposed through the Atlassian MCP server with `rovo:mcp`, so Claude Code, Cursor and VS Code can ask "is ledger safe while Maya is out?" with the user's own permissions. The standout use is in the pull request: a coding agent calls `suggest-reviewers` and tags one person who knows the code plus the person closest to becoming a backup, so review itself grows coverage. Tested from Claude Code on Dec 21 against the development install. The skill is published as a plain SKILL.md in the public repo.

## AI tools question

> Yes. I built Understudy with Claude Code (Anthropic) as a pair programmer: it wrote most of the code, tests and docs from my product requirements, ran the Forge CLI, and drove the browser for site setup. I made the product decisions, reviewed the work, and did every sign-in and approval. The app itself calls no outside AI service; its agent features run on Rovo.

Adjust the wording to match how you see your own role.

## Forge feedback question

Things that cost real time, in case the form asks what to improve:

> - **Issue event filters and null labels.** Jira often sends `labels: null` in `avi:jira:updated:issue`, even for labelled items, so a "null-safe" filter (`labels != null && labels.includes(...)`) silently drops every event. The filter needs `labels == null || ...`.
> - **`privacy.reportPersonalData` rejects with a raw HTTP Response**, not an Error, which crashed the function with "runtime exit error code 7". The real cause was a missing `report:personal-data` scope, which the docs could flag more clearly.
> - **`rovo:mcp` and multi-product installs.** With the app installed in Jira and Confluence, the MCP server refused until tools were enabled on both installs, and then ran the tools in the Confluence install, whose storage is separate from Jira's.
> - **Teamwork Graph** keeps documents for about 30 days and returns connector reviewers as fields rather than relationships; both are worth stating in the API docs.
> - **One `fiveMinute` scheduled trigger per manifest**, and changing a trigger restarts its schedule, which makes testing nightly jobs slow.
> - **`app.rovo`**: the CLI didn't yet accept it during the submission window, with a Jan 5 requirement.

## Before you press Submit

- [ ] The video is public on YouTube, under 5 minutes, and its link is in the form.
- [ ] The install link opens the install page for Understudy (production).
- [ ] Category, three bonuses and the App ID are filled in.
- [ ] Eligibility and survey checkboxes: **you**.
