# Understudy

**Know who steps in before someone steps away.**

## What it does

Understudy is a Jira app that counts, for every service, how many people could step in if one person left. It counts three kinds of knowledge: changing the code, running the service during an incident, and explaining it in docs. Then it turns each gap into handover work before an outage exposes it.

A manager finishes the core loop in one sitting:

1. **See coverage.** A map lists every service with three lanes: code, incidents and docs. Each lane shows how many people count as understudies, with zero and one flagged. Select a cell to see the pull requests, incidents and pages behind it.
2. **Simulate an absence.** Pick a person. The map redraws without them and lists the lanes that fall to one person or nobody, plus the pages only they have edited.
3. **Assign understudies.** For each gap, Understudy proposes a concrete task (shadow the next incident, pair-review the next pull requests, co-edit the runbook) and the best candidate, then creates the Jira work items in one click.
4. **Watch coverage rise.** A closed handover item counts as real exposure, so coverage updates as soon as the work is done.

The same engine answers in Rovo Chat: "Who could cover ledger next week?" or "Draft a handover for Maya".

## Who it's for

- **Engineering managers** with 8 to 15 engineers and 3 to 6 services, at the moment of a resignation, a parental leave, a reorg or an on-call change.
- **Senior engineers** planning a vacation, or tired of being the only person who gets paged for one system.
- **Platform and SRE leads** running a quarterly reliability review across all services.

## Why it matters

When someone leaves, a team loses whatever only that person knew, and most teams find the gap during the next incident. Nothing in Jira today shows a manager, service by service, who else could step in.

- In Panopto's survey of more than 1,000 US workers, 42% of role knowledge was held by that worker alone. The survey priced poor knowledge sharing at $47M a year for a large US company. (Panopto, Workplace Knowledge and Productivity Report. It's an older vendor survey, so treat it as directional.)
- Across 133 popular GitHub applications, 46% had a truck factor of one and another 28% a truck factor of two (Avelino et al., "A novel approach for estimating truck factors").
- CodeScene's documentation notes that many codebases depend on just two or three developers.

## What's different

Tools that measure knowledge concentration, such as CodeScene, read code authorship. Understudy also counts who handled incidents and who keeps the runbook current, which is where code-only tools are blind. In the demo, the three gaps that matter are an incident rotation, a codebase and a runbook, all held by the same person.

## Built on Teamwork Graph, runs on Atlassian

Understudy reads pull requests, reviews, documents, Confluence contributions and work items through the Teamwork Graph API. It also loads its own sample company through a Teamwork Graph connector, so a fresh site shows the full story within minutes. It declares no external hosts and stores nothing outside Forge.

## Privacy

Understudy is service-first. No screen ranks people, the map shows counts only, and what-if names one person at a time and saves nothing. A Jira admin can turn what-if off for the whole site.

All people and companies in the sample and the video are fictional.
