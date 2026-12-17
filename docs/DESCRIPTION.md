# Understudy

**Know who steps in before someone steps away.**

## What it does

Understudy is a Jira app for engineering managers. It counts, for every service, how many people could step in if one person were away. It counts three kinds of knowledge: changing the code, running the service during an incident, and explaining it in docs. Then it turns each gap into assigned Jira work before the absence starts.

The moments it's built for are planned: parental leave, holidays, on-call changes, reorgs and departures. In the demo, Maya Lindqvist starts six weeks of parental leave on Jan 4, and her manager Priya wants that leave to be quiet for Maya and for on-call.

A manager finishes the core loop in one sitting:

1. **See coverage.** The Coverage tab opens with a headline, such as "3 services are one person or less from trouble", then lists services riskiest first. Each service has three lanes: code, incidents and docs. Each lane shows how many people count as understudies, with nobody and one person flagged. Every count has an **Evidence** link that lists the pull requests, incidents and pages behind it, newest first, with work item keys linking to Jira. A short "How we count" note and a legend sit under the map.
2. **Plan an absence.** Pick a person and, optionally, a reason (Holiday, Parental leave, Sick leave, Leaving the team, Other). The map redraws without them and lists the lanes that fall to one person or nobody, plus the pages only they have edited. On the sample company, **Plan Maya's leave** runs this in one click.
3. **Assign understudies.** For each gap, Understudy proposes a concrete task (shadow the next incident, pair-review the next pull requests, co-edit the runbook), the best candidate and a mentor. One click creates the Jira work items. Gaps that already have an open item are shown as in progress instead of duplicated.
4. **Watch coverage rise.** Each handover work item has an **Understudy handover** panel that says which gap it closes, who the understudy is, how many people cover that lane today, and whether the item is Open, Practice or Counts in full. Closing the item updates the map, and the top of the Coverage tab lists what changed.

### Practice, not paperwork

Closing a ticket isn't the same as knowing a system. So a closed handover counts only as **practice**: it helps right away, but it fades within weeks. If the understudy then does real work in that service and lane (handles an incident, reviews a pull request, edits a page), the handover **counts in full** and ages like any other work. The map shows how many people in each lane count only through practice so far.

## Use it where the question comes up

- **Jira dashboards.** The "Understudy coverage" gadget shows the riskiest services and what changed this week, with counts only.
- **Rovo agent.** The Understudy agent answers "Who could cover ledger next week?" or "Maya is on leave for six weeks. What do we need to hand over?" It can also create the handover: it drafts first, asks which Jira space to use, and creates nothing until the user says yes.
- **Outside agents, through MCP.** The same four tools are exposed through the Atlassian MCP server, so Claude Code, Cursor, VS Code and other MCP clients can ask the same questions with the user's own permissions.
- **A reusable skill.** The `service-coverage` skill teaches any agent which tool to use, and the rules: call a tool for every fact, never rank people, and get a yes before creating anything. It ships as a Rovo skill and as a plain SKILL.md file for other agents.

## Who it's for

- **Engineering managers** with 8 to 15 engineers and 3 to 6 services, before a parental leave, a holiday season, an on-call change, a reorg or a departure.
- **Senior engineers** planning time off, or tired of being the only person who gets paged for one system.
- **Platform and SRE leads** running a quarterly reliability review across all services.

## Why it matters

When someone is away, a team loses access to whatever only that person knows, and most teams find the gap during the next incident. Nothing in Jira today shows a manager, service by service, who else could step in.

- In Panopto's survey of more than 1,000 US workers, 42% of role knowledge was held by that worker alone. The survey priced poor knowledge sharing at $47M a year for a large US company. (Panopto, Workplace Knowledge and Productivity Report. It's an older vendor survey, so treat it as directional.)
- Across 133 popular GitHub applications, 46% had a truck factor of one and another 28% a truck factor of two (Avelino et al., "A novel approach for estimating truck factors", 2016).
- CodeScene's documentation notes that many codebases depend on just two or three developers.

## How it differs

| Kind of tool | Examples | What they typically measure | What Understudy does differently |
|---|---|---|---|
| Code ownership and bus-factor tools | CodeScene, git-based truck-factor tools | Who wrote the code, from version-control history. CodeScene can also simulate a developer leaving. | Counts incidents and docs as well as code, per service. A service that's safe in code can still rest on one person during an outage. |
| Service catalogs with ownership fields | Backstage, Compass | The owning team or on-call contact that someone entered for each component | Counts who has recently done the work, weighted by how recent it is, instead of reading a field someone has to keep current. An owner field says who is responsible; it doesn't say how many people could actually step in. |
| Engineering analytics | LinearB, Swarmia, Jellyfish | Mostly delivery flow and where engineering time goes | Answers one narrow question, "who could step in?", and doesn't score people. |

What none of these typically do is close the loop. Understudy turns each gap into an assigned Jira work item with a named understudy and mentor, and then checks whether real work followed before it gives full credit.

It doesn't replace them. Understudy doesn't analyze code quality or hotspots, and in live mode it needs a small service map (which it can draft for you) because it doesn't read a catalog.

## Built on Teamwork Graph, runs on Atlassian

Understudy reads pull requests, reviews, documents, Confluence contributions and work items through the Teamwork Graph API. It loads its own fictional sample company through a Teamwork Graph connector, and a copy of the sample also ships inside the app, so a fresh site works the moment the app is installed. It declares no external hosts and stores nothing outside Forge.

## Privacy

Understudy is service-first. No screen ranks people, and the map shows counts only. Absence planning names one person at a time, notifies no one, and saves nothing but a log entry: Jira admins see the last 20 plans in Settings (who ran one, for whom, the reason and when). A Jira admin can turn absence planning off for the whole site. Then the evidence lists show work and roles but no names, and the agent and MCP tools answer coverage questions with counts only and decline to plan an absence. Handover drafts for current gaps still name the suggested understudy, as the Handover plan tab does.

All people and companies in the sample and the video are fictional.
