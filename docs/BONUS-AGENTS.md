# Best Agents (Rovo/Assignable) bonus

Understudy includes a Rovo agent that answers coverage questions in chat and can act on the answer: it drafts a handover and, after the user says yes, creates it as Jira work items. It uses the same engine and data as the Jira page. Its four actions and its skill are reusable: other Rovo agents can call them, and outside agents reach the same tools through MCP (docs/BONUS-MCP.md). The core loop on the Jira page never needs the agent.

## The agent

`rovo:agent` with key `understudy-agent`. It has four actions and one skill, and these conversation starters:

- "Which services are one person away from trouble?"
- "Who could cover ledger next week?"
- "Maya is on leave for six weeks. What do we need to hand over?"
- "Create the handover for Maya in the OPS space"

Its prompt tells it to call an action for every fact, to answer in plain sentences, and never to rank people or comment on anyone's performance. Coverage is about services, not people. It also sets the order for writes: draft first, show the draft, ask for the Jira space if it isn't known, get an explicit yes, then create and list the work item keys.

## Actions

| Action | Verb | Input | Returns |
|---|---|---|---|
| `get-service-coverage` | GET | `service` | The service's coverage and weakest lane, and for each lane how many people could step in, who they are, and how many count only through handover practice |
| `simulate-absence` | GET | `person` | The lanes that would fall to one person or nobody, and the pages only that person has edited |
| `draft-handover` | GET | `person` (optional) | One task per gap with a suggested understudy and a mentor, or a plan for the current gaps if no person is given. Gaps that already have an open item are marked "Already in progress as KEY". |
| `create-handover-items` | CREATE | `person` (optional), `space` (Jira space key, optional) | The keys and summaries of the work items it created, or a plain reason it created nothing |

Each action resolves loose input, such as "maya" or "Payments API", to a person or service. When it can't, it answers plainly and lists the services it knows. Each action respects the admin's what-if switch: with it off, coverage answers give counts without names, and absence planning is declined.

The CREATE action recomputes the plan itself, so it creates exactly what the draft showed and skips gaps that already have an open item. It runs as the user, so Jira's permissions decide which spaces it can write to. If no space is given and none is set in Understudy, it asks for one instead of guessing.

## The skill

`rovo:skill` with key `service-coverage`, loaded from `skills/service-coverage/SKILL.md` and listed under the agent's `skills`. It declares the four actions as dependencies. The skill holds what any agent needs to use the tools well:

- a table from question to tool and inputs (for example, "which services are one person away from trouble" means `draft-handover` with no person)
- five rules: call a tool for every name and number, never rank people, get a yes before creating anything, respect the what-if switch, and don't invent scores the tools didn't return
- worked examples, including "Plan Maya's parental leave" and "Yes, put them in OPS"

Because the knowledge lives in a skill rather than only in one agent's prompt, another Rovo agent can add the skill and get the same behavior.

## A short conversation

> **Priya:** Maya is on leave for six weeks. What do we need to hand over?
>
> **Understudy:** Handover draft for Maya Lindqvist: 1. Pair-review the next ledger pull requests: Diego Alvarez, with Maya Lindqvist. 2. Co-edit the Ledger runbook: Fatima Haddad… 4. Co-edit the Payments API runbook: Tomás Reyes… Which Jira space should I use?
>
> **Priya:** OPS. Go ahead.
>
> **Understudy:** Created 4 work items in OPS: OPS-12: Pair-review the next ledger pull requests (Diego Alvarez)…

The answers are the action's own sentences; the agent adds no numbers of its own.

## Why an agent fits here

The moments that trigger Understudy are conversational. "Who could cover ledger next week?" comes up in a planning chat, not on a dashboard. The agent answers where the question is asked, from the same numbers the manager would see on the map, and now it can finish the job: the handover is created in the same conversation, with the user's confirmation, instead of sending them to another screen.
