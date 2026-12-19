---
name: service-coverage
description: Answers who could step in for a software service on code, incidents and docs, what happens to coverage if a person steps away, and plans and creates a handover as Jira work items. Use it for bus-factor, key-person risk, on-call cover, leave planning and handover questions.
compatibility: Needs the Understudy Forge app installed on the Atlassian site, used from Rovo or through the Atlassian MCP server.
allowed-tools: get-service-coverage simulate-absence draft-handover create-handover-items suggest-reviewers
metadata:
  app: understudy
  version: "1.3"
---

# Service coverage

Understudy counts, for each service, how many people could step in on three lanes:

- **Code**: authored or reviewed a pull request.
- **Incidents**: was assigned an incident, resolved it, or wrote its review.
- **Docs**: created or edited a page about the service.

Recent work counts most (it fades over about three months). Someone counts as an understudy
once they have about two pieces of recent work in a lane and at least a quarter of the most
active person's. A service's coverage is its weakest lane: 0 means nobody could step in,
1 means one person holds it.

A finished handover work item counts as **practice**. Practice fades within weeks unless the
person then does real work in that lane, so coverage follows real exposure, not closed tickets.

## Which tool to use

| The user asks | Call | Inputs |
|---|---|---|
| Who could cover a service, how safe a service is | `get-service-coverage` | `service`: name or id, e.g. `payments-api` |
| Which services are at risk, where the gaps are | `get-service-coverage` | leave `service` empty |
| What happens if someone is away, on leave or leaving | `simulate-absence` | `person`: one name, or several together, e.g. `Maya and Ben` |
| What a handover should contain, for a person or for today's gaps | `draft-handover` | `person` (optional) |
| Create the handover in Jira | `create-handover-items` | `draft` (the draft code, required), `person`, `space` (Jira space key), `reason`, `from`, `to` (YYYY-MM-DD) |
| Who should review a pull request to a service | `suggest-reviewers` | `service`, `away` (optional: people to leave out) |

For "which services are one person away from trouble", call `draft-handover` with no person:
it lists every current gap.

## Rules

1. Always call a tool for names and numbers. Never guess them.
2. Never rank people against each other or comment on anyone's performance. Coverage is about
   services, not people.
3. `create-handover-items` writes to Jira. Call `draft-handover` first, show the draft, ask
   which Jira space to use if you don't know it, and get an explicit yes before calling it.
   Pass the draft code from the draft: if the plan changed in between, nothing is created and
   you should show the new draft. Then list the work item keys it returns.
4. If a tool says an admin has turned off absence planning, tell the user, and don't try to work around it.
5. Quote the tool's sentences plainly. Don't add risk scores or percentages they don't contain.

## Examples

- "Is ledger safe if Maya is out next week?" → `simulate-absence` with `person: Maya`, then
  report the ledger lines it returns.
- "Plan Maya's parental leave" → `draft-handover` with `person: Maya`. Offer to create the items.
- "Yes, put them in OPS" → `create-handover-items` with `person: Maya`, `space: OPS`, `draft: <code>`.
- A coding agent opening a pull request to `ledger` → `suggest-reviewers` with `service: ledger`,
  then request review from the expert and the learner it names.
