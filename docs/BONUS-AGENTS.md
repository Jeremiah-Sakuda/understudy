# Agents bonus

Understudy includes a Rovo agent that answers coverage questions in chat, using the same engine and data as the Jira page. The agent adds to the core loop; the loop never needs it.

## The agent

`rovo:agent` with key `understudy-agent`, with three conversation starters:

- "Who could cover ledger next week?"
- "What happens if Maya steps away?"
- "Draft a handover for Maya"

Its prompt tells it to call an action for every fact, to answer in plain sentences, and never to rank people or comment on anyone's performance. Coverage is about services, not people.

## Actions

| Action | Input | Returns |
|---|---|---|
| `get-service-coverage` | `service` | The service's coverage and weakest lane, and for each lane how many people could step in and who |
| `simulate-absence` | `person` | The lanes that would fall to one person or nobody, and the pages only that person has edited |
| `draft-handover` | `person` (optional) | One task per gap with a suggested understudy and a mentor, or a plan for the current gaps if no person is given |

Each action resolves loose input, such as "maya" or "Payments API", to a person or service. When it can't, it answers plainly and lists the services it knows. Each action respects the admin's what-if switch. The agent drafts and the page creates: work items are created in one click on the handover plan, where the manager reviews them first.

## Why an agent fits here

The moments that trigger Understudy are conversational. "Who could cover ledger next week?" comes up in a planning chat, not on a dashboard. The agent answers in the place the question is asked, from the same numbers the manager would see on the map.
