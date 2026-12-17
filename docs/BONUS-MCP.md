# Best app with Atlassian MCP bonus

Understudy exposes its four coverage tools through the Atlassian MCP server with a `rovo:mcp` module, and publishes the skill that teaches an agent how to use them as a plain SKILL.md file. An engineer can ask "is ledger safe while Maya is out?" from their editor or terminal and get the same answer the Jira page gives, with the same permissions and the same privacy rules.

## What's exposed

`rovo:mcp` with key `understudy-mcp` and name **Understudy** lists four tools. They're the same Forge actions the Rovo agent uses, so there's one implementation and one set of rules.

| Tool | Input | What an outside agent gets | Why it's useful there |
|---|---|---|---|
| `get-service-coverage` | `service` | Coverage for one service, its weakest lane, and for each lane how many people could step in, who, and how many only through handover practice | Check a service before a risky change, a release or an on-call swap, without leaving the editor |
| `simulate-absence` | `person` | The lanes that would fall to one person or nobody without that person, and the pages only they have edited | Plan leave or a rotation change from wherever the planning happens |
| `draft-handover` | `person` (optional) | One task per gap with a suggested understudy and mentor; with no person, the current gaps. Open items are marked in progress. | Turn "who else knows this?" into a list of concrete tasks |
| `create-handover-items` | `person`, `space` (both optional) | The Jira work items it created, by key | Finish the job in the same conversation, after the user says yes |

Each tool answers in plain sentences, so any client can quote it without knowing Understudy's data model. Loose input such as "maya" or "Payments API" resolves to a person or service; unknown names get a plain answer listing what exists.

## The open SKILL.md

`skills/service-coverage/SKILL.md` is written in the Agent Skills format: YAML frontmatter (`name`, `description`, `compatibility`, `allowed-tools`, `metadata`) and a short Markdown body. The same file is the app's `rovo:skill`, and it can be added to outside agents alongside the MCP server. It tells the agent:

- which tool answers which question, with inputs (for example, "which services are one person away from trouble" means `draft-handover` with no person)
- to call a tool for every name and number instead of guessing
- never to rank people or comment on performance
- to call `draft-handover` first, show the draft, ask for the Jira space, and get an explicit yes before `create-handover-items`
- to report it plainly if an admin has turned what-if off, and not to work around it

For Claude Code, copy the folder to `~/.claude/skills/service-coverage/` (or `.claude/skills/` in a project). Other clients that support Agent Skills take the same folder. Clients may show the tools with a prefix (for example `mcp__understudy__get-service-coverage` in Claude Code); the skill uses the bare names, which is enough for the agent to match them.

The file needs a public home and a license to count as open source: see docs/TODO-BY-HAND.md.

## How a judge connects

1. **Install Understudy** on a Jira site with Rovo, as in docs/INSTALL.md.
2. **Turn the tools on for the site.** External MCP exposure is off by default and set per site. An org or site admin goes to admin.atlassian.com, **Apps**, **Sites**, picks the site, **Connected apps**, **Understudy**, **Tools**, and turns Understudy's tools on.
3. **Add the server to an MCP client.** The URL is `https://mcp.atlassian.com/forge/<appId>`, where `<appId>` is the UUID at the end of the app's ID (`ari:cloud:ecosystem::app/<appId>`). The submission form lists the App ID. For Claude Code:
   ```powershell
   claude mcp add --transport http understudy https://mcp.atlassian.com/forge/<appId>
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
| "Plan Maya's parental leave and put it in OPS" | `draft-handover`, then, after a yes, `create-handover-items` with `person: Maya`, `space: OPS` | The draft first; after the yes, "Created 4 work items in OPS" with their keys |

## Safety

- **User permissions.** Tools run with the invoking user's permissions. `create-handover-items` creates work items as that user, so Jira decides which spaces they can write to.
- **No write without a yes.** The skill's rules require a draft, a space and an explicit yes before `create-handover-items`. The action also recomputes the plan itself and skips gaps that already have an open item, so a repeated call doesn't duplicate work.
- **Privacy follows the site's switch.** When a Jira admin turns what-if off, the tools answer coverage questions with counts only and decline to plan an absence, exactly as the page and the Rovo agent do. No tool returns weights, scores or rankings.
- **Admin control.** Nothing is exposed until an admin turns the tools on for the site, and they can turn them off again at any time.
- **No egress.** The app declares no external hosts. The MCP server is Atlassian's; Understudy's code still runs only on Forge.

## Status

`rovo:mcp` is a Forge Preview feature and needs Rovo active on the site. From Jan 5, 2027, Atlassian requires `app.rovo` metadata in the manifest of apps that define `rovo:mcp` or `rovo:skill`; docs/RULES.md has the details. Source: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/ and https://developer.atlassian.com/platform/forge/build-a-hello-world-rovo-mcp/
