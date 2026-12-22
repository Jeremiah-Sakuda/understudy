# Best Agents (Rovo/Assignable) bonus

Understudy includes a Rovo agent that answers coverage questions in chat and can act on the answer: it drafts a handover and, after the user says yes, creates it as Jira work items. It uses the same engine and data as the Jira page. Its five actions and its skill are reusable: other Rovo agents can call them, and outside agents reach the same tools through MCP (docs/BONUS-MCP.md). The core loop on the Jira page never needs the agent.

## The agent

`rovo:agent` with key `understudy-agent`. It has five actions and one skill, and these conversation starters:

- "Which services are one person away from trouble?"
- "Who could cover ledger next week?"
- "Maya is on leave for six weeks. What do we need to hand over?"
- "Create the handover for Maya in the OPS space"
- "Who should review the next ledger pull request?"

Its prompt tells it to call an action for every fact, to answer in plain sentences, and never to rank people or comment on anyone's performance. Coverage is about services, not people. It also sets the order for writes: draft first, show the draft, ask for the Jira space if it isn't known, get an explicit yes, then create with the draft code and list the work item keys. Several people can be away at once: the agent passes them together, for example "Maya and Ben".

## Actions

| Action | Verb | Input | Returns |
|---|---|---|---|
| `get-service-coverage` | GET | `service` (optional) | The service's coverage and weakest lane, and for each lane how many people could step in, who they are, and how many count only through handover practice. With no service, every service and lane that rests on one person or nobody, riskiest first |
| `simulate-absence` | GET | `person` (one name or several, such as "Maya and Ben") | The lanes that would fall to one person or nobody while they're all away, and the pages only they have edited |
| `draft-handover` | GET | `person` (optional, one or several) | One task per gap with a suggested understudy and a mentor, or a plan for the current gaps if no person is given. Gaps that already have an open item are marked "Already in progress as KEY". Ends with a draft code, such as "Draft code ZBWJ2G". |
| `create-handover-items` | CREATE | `draft` (the draft code, required); `person`, `space` (Jira space key), `reason`, `from`, `to` (YYYY-MM-DD), optional; with a start date, items are due a week before it | The keys and summaries of the work items it created, or a plain reason it created nothing |
| `suggest-reviewers` | GET | `service` | For a pull request to that service: one person who knows the code to review it (with several, the one with the least recent work across the service, to spread the load), plus a good next backup (someone with recent work there or nearby) and about how many recent reviews would make them one |

Each action resolves loose input, such as "maya" or "Payments API", to a person or service. When it can't, it answers plainly and lists the services it knows. Each action respects the admin's absence-planning switch: with it off, coverage and reviewer answers give counts without names, and absence planning is declined. Every absence planned through the agent or MCP goes into the same admin log as the page's.

## Confirm before write, with a stale-plan check in code

The draft code is a short hash of which gaps the draft would fill and who takes each. `create-handover-items` recomputes the plan itself. If the code passed with `draft` no longer matches (someone's work or a work item moved since the draft), it creates nothing and says so, with the new code, so the agent shows the new draft and asks again. So the gaps and people can't change between the draft and the create step. The yes itself comes from the agent's instructions and Rovo's own confirmation card.

The action also skips gaps that already have an open item, so a repeated call doesn't duplicate work. It runs as the user, so Jira's permissions decide which spaces it can write to. If no space is given and none is set in Understudy, it asks for one instead of guessing.

## Reviewer suggestions

`suggest-reviewers` turns everyday code review into coverage. For ledger on the sample, it answers:

> ledger code: 1 person could step in today.
> Ask Maya Lindqvist to review: they are the only one who knows this code, so the second reviewer matters more than usual.
> Add Diego Alvarez as a second reviewer to grow coverage: about 2 recent reviews would make them a backup.

A team lead can ask it in Rovo Chat, and a coding agent opening a pull request can call it through MCP to choose whom to tag.

## The skill

`rovo:skill` with key `service-coverage`, loaded from `skills/service-coverage/SKILL.md` (version 1.3) and listed under the agent's `skills`. It declares the five actions as dependencies. The skill holds what any agent needs to use the tools well:

- a table from question to tool and inputs (for example, "which services are one person away from trouble" means `draft-handover` with no person, and "who should review a pull request" means `suggest-reviewers`)
- five rules: call a tool for every name and number, never rank people, get a yes and pass the draft code before creating anything, respect the absence-planning switch, and don't invent scores the tools didn't return
- worked examples, including "Plan Maya's parental leave", "Yes, put them in OPS", and a coding agent opening a pull request to ledger

Because the knowledge lives in a skill rather than only in one agent's prompt, another Rovo agent can add the skill and get the same behavior.

## A short conversation

> **Priya:** Maya is on leave for six weeks. What do we need to hand over?
>
> **Understudy:** Handover draft for Maya Lindqvist: 1. Pair-review the next ledger pull requests: Diego Alvarez, with Maya Lindqvist. 2. Co-edit the Ledger runbook: Fatima Haddad… 3. Shadow the next payments-api incident: Ben Adeyemi… 4. Co-edit the Payments API runbook: Tomás Reyes… Which Jira space should I use?
>
> **Priya:** OPS. Go ahead.
>
> **Understudy:** Created 4 work items in OPS: OPS-12: Pair-review the next ledger pull requests (Diego Alvarez)…
>
> **Priya:** What if Ben is out over the holidays too?
>
> **Understudy:** While Maya Lindqvist and Ben Adeyemi are away: ledger code would go from 1 to 0 (nobody left)… Pages only Maya Lindqvist and Ben Adeyemi have edited: Ledger runbook, Payments API runbook, Reconciliation guide, Settlement FAQ.

The answers are the action's own sentences; the agent adds no numbers of its own. The draft code appears at the end of the draft and is passed back on create; the agent doesn't need to dwell on it.

## Why an agent fits here

The moments that trigger Understudy are conversational. "Who could cover ledger next week?" comes up in a planning chat, and "who should review this?" comes up while opening a pull request, not on a dashboard. The agent answers where the question is asked, from the same numbers the manager would see on the map, and it can finish the job: the handover is created in the same conversation, after the user's yes and a draft-code check in code, instead of sending them to another screen.
