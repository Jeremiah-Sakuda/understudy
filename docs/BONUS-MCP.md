# Best app with Atlassian MCP bonus

## Try it in three steps

1. **Turn the tools on (org or site admin).** admin.atlassian.com, the site's settings, **Connected apps**, **Understudy**, **Details**, then under **Tools** ("Expose tools to MCP-compatible apps") select **Enable tools**. Do this for both of Understudy's installs (Jira and Confluence) if it has two.
2. **Add the server to Claude Code**, then run `/mcp`, choose **understudy** and sign in with your Atlassian account:
   ```powershell
   claude mcp add --transport http understudy https://mcp.atlassian.com/forge/884b533a-90bf-4407-a2b5-bfa1d5f67aa6
   ```
3. **Ask:** "Who should review my ledger pull request?"

`rovo:mcp` is a Forge Preview feature and needs Rovo on the site. Tested from Claude Code on Dec 21 against the development install on the demo site (the tool names carry a `_development` suffix there).

**One limit.** If Understudy is installed in Confluence as well as Jira on the same site, the MCP server runs the tools in the Confluence install, which keeps its own storage. Answers then don't include handovers closed in Jira, and items created through `create-handover-items` aren't tracked on the Jira page. With the Jira-only install link, there's one install and no gap.

## What it is

Understudy exposes its five coverage tools through the Atlassian MCP server with a `rovo:mcp` module, and publishes the skill that teaches an agent how to use them as a plain SKILL.md file. An engineer can ask "is ledger safe while Maya is out?" from their editor or terminal and get the same answer the Jira page gives, with the same permissions and the same privacy rules. A coding agent opening a pull request can ask who to tag so that the review also grows coverage.

## What's exposed

`rovo:mcp` with key `understudy-mcp` and name **Understudy** lists five tools. They're the same Forge actions the Rovo agent uses, so there's one implementation and one set of rules.

| Tool | Input | What an outside agent gets | Why it's useful there |
|---|---|---|---|
| `get-service-coverage` | `service` (optional) | Coverage for one service, its weakest lane, and for each lane how many people could step in, who, and how many only through handover practice. With no service, every thin lane across services, riskiest first | Check a service before a risky change, a release or an on-call swap, without leaving the editor |
| `simulate-absence` | `person` (one or several, such as "Maya and Ben") | The lanes that would fall to one person or nobody while they're away, and the pages only they have edited | Plan leave or a rotation change from wherever the planning happens |
| `draft-handover` | `person` (optional) | One task per gap with a suggested understudy and mentor; with no person, the current gaps. Open items are marked in progress. Ends with a draft code. | Turn "who else knows this?" into a list of concrete tasks |
| `create-handover-items` | `draft` (required); `person`, `space`, `reason`, `from`, `to` (optional) | The Jira work items it created, by key. If the draft code no longer matches the plan, nothing is created. | Finish the job in the same conversation, after the user says yes |
| `suggest-reviewers` | `service` | One person who knows the service's code to review (picked to spread the load), plus a good next backup (someone with recent work there or nearby) and about how many recent reviews would make them one | A coding agent opening a pull request picks reviewers so that review spreads knowledge |

Each tool answers in plain sentences, so any client can quote it without knowing Understudy's data model. Loose input such as "maya" or "Payments API" resolves to a person or service; unknown names get a plain answer listing what exists.

## The coding-agent use case

Most coverage tools live on a dashboard. The moment that spreads code knowledge is the pull request, and that's where coding agents now work. When Claude Code (or Cursor, or VS Code's agent) is about to open a pull request to `ledger`, it can call `suggest-reviewers` and get:

> ledger code: 1 person could step in today.
> Ask Maya Lindqvist to review: they are the only one who knows this code, so the second reviewer matters more than usual.
> Add Diego Alvarez as a second reviewer to grow coverage: about 2 recent reviews would make them a backup.

The agent tags both. Maya keeps the change safe, and Diego's review counts toward the code lane, so after about two such reviews ledger code should no longer rest on one person. The skill's examples include this case, so an agent with the skill installed does it without being told which tool to use.

## The open SKILL.md

`skills/service-coverage/SKILL.md` is written in the Agent Skills format: YAML frontmatter (`name`, `description`, `compatibility`, `allowed-tools`, `metadata`) and a short Markdown body. The same file is the app's `rovo:skill`, and it can be added to outside agents alongside the MCP server. It tells the agent:

- which tool answers which question, with inputs (for example, "which services are one person away from trouble" means `draft-handover` with no person)
- to call a tool for every name and number instead of guessing
- never to rank people or comment on performance
- to call `draft-handover` first, show the draft, ask for the Jira space, get an explicit yes, and pass the draft code to `create-handover-items`
- to call `suggest-reviewers` for "who should review a pull request to this service"
- to report it plainly if an admin has turned absence planning off, and not to work around it

For Claude Code, copy the folder to `~/.claude/skills/service-coverage/` (or `.claude/skills/` in a project). Other clients that support Agent Skills take the same folder. Clients may show the tools with a prefix (for example `mcp__understudy__get-service-coverage` in Claude Code); the skill uses the bare names, which is enough for the agent to match them.

The skill is open source under the MIT license: [skills/service-coverage/SKILL.md](https://github.com/Jeremiah-Sakuda/understudy/blob/main/skills/service-coverage/SKILL.md).

## How a judge connects

1. **Install Understudy** on a Jira site with Rovo, as in docs/INSTALL.md.
2. **Turn the tools on for the site.** External MCP exposure is off by default and set per site. An org or site admin goes to admin.atlassian.com, **Apps**, **Sites**, picks the site, **Connected apps**, **Understudy**, **Tools**, and turns Understudy's tools on, for the Jira and the Confluence install alike.
3. **Add the server to an MCP client.** The URL is `https://mcp.atlassian.com/forge/884b533a-90bf-4407-a2b5-bfa1d5f67aa6` (the UUID at the end of the app's ID, `ari:cloud:ecosystem::app/884b533a-90bf-4407-a2b5-bfa1d5f67aa6`). For Claude Code:
   ```powershell
   claude mcp add --transport http understudy https://mcp.atlassian.com/forge/884b533a-90bf-4407-a2b5-bfa1d5f67aa6
   ```
   Then run `/mcp` inside Claude Code and sign in. Other clients (Cursor, VS Code and others with remote MCP support) take the same URL as an HTTP server.
4. **Sign in with OAuth 2.1** as an Atlassian user on that site. Every tool call then runs as that user.

## Example prompts

On the sample company, with no handover items yet:

| Prompt | Tool the agent calls | What comes back |
|---|---|---|
| "How safe is payments-api right now?" | `get-service-coverage` with `service: payments-api` | Coverage 1, weakest lane incidents. Code: 4 people. Incidents: 1 person (Maya Lindqvist). Docs: 2 people. |
| "Is ledger safe if Maya is out next week?" | `simulate-absence` with `person: Maya` | Ledger code and ledger docs would go from 1 to 0, payments-api incidents from 1 to 0, payments-api docs from 2 to 1, and three runbooks only Maya has edited |
| "Which services are one person away from trouble?" | `draft-handover` with no person | Four tasks for today's gaps: co-edit the Fraud rules runbook (Kira Novak), pair-review ledger (Diego Alvarez), co-edit the Ledger runbook (Fatima Haddad), shadow the next payments-api incident (Ben Adeyemi) |
| "What if Maya and Ben are both out?" | `simulate-absence` with `person: Maya and Ben` | The same four lanes fall as for Maya alone, and a fourth page has no other editor: Settlement FAQ |
| "Who should review my ledger pull request?" | `suggest-reviewers` with `service: ledger` | Maya Lindqvist to review, and Diego Alvarez as a second reviewer: about 2 recent reviews would make them a backup |
| "Plan Maya's parental leave and put it in OPS" | `draft-handover`, then, after a yes, `create-handover-items` with `person: Maya`, `space: OPS`, `draft: <code>` | The draft and its code first; after the yes, "Created 4 work items in OPS" with their keys |

## Safety

- **User permissions.** Tools run as the invoking user. Coverage comes from Understudy's site-wide cache, so everyone gets the same counts. `create-handover-items` creates work items as that user, so Jira decides which spaces they can write to.
- **A yes before any write, and a stale-plan check in code.** The yes comes from the skill's rules and the client's own tool approval. The rules require a draft, a space and an explicit yes before `create-handover-items`. The action recomputes the plan itself; if the draft code it's given no longer matches, it creates nothing. It also skips gaps that already have an open item, so a repeated call doesn't duplicate work.
- **Privacy follows the site's switch.** When a Jira admin turns absence planning off, the tools answer coverage and reviewer questions with counts only and decline to plan an absence, exactly as the page and the Rovo agent do. No tool returns weights, scores or rankings, and each absence an MCP client plans is logged for admins, labelled "through Rovo or MCP".
- **Admin control.** Nothing is exposed until an admin turns the tools on for the site, and they can turn them off again at any time.
- **No egress.** The app declares no external hosts. The MCP server is Atlassian's; Understudy's code still runs only on Forge.

## Status

`rovo:mcp` is a Forge Preview feature and needs Rovo active on the site. From Jan 5, 2027, Atlassian requires `app.rovo` metadata in the manifest of apps that define `rovo:mcp` or `rovo:skill`; docs/RULES.md has the details. Source: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/ and https://developer.atlassian.com/platform/forge/build-a-hello-world-rovo-mcp/
