# Install Understudy

Two steps to the first result, about two minutes. Everything after step 3 is optional.

Understudy ships with Fernhill Payments, a fictional team of 12 engineers with 5 services and six months of history. A copy is bundled inside the app, so the map and the absence plan work the moment the app is installed, with no setup.

You need to be an admin on the Jira site, and the site needs at least one Jira space for the handover items (create any space first if it has none). Apps that read Teamwork Graph may need an organization admin to install them; whoever created a test site is normally its org admin.

## 1. Install the app

1. Open the [install link](https://developer.atlassian.com/console/install/884b533a-90bf-4407-a2b5-bfa1d5f67aa6?signature=AYABeHUCT67gey4atu00Yw3TWb4AAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBdZRwn1xBV9D%2BEsQ7VQdJlAAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJN3RU4Gr8%2FZV25mugIBEIA7DzAZhMhPx4xXCdTJQM9ylPQJIY%2BsVdFusofC2Jk7dT5fJBBiDWZgKla%2FoCf110gPeXXIRmH%2BW7pa9OwAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEJoFHgcrQL44Ht1O06pNpUAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMqsIP9tOKOCgnTPk3AgEQgDvvodPQsoibc2J1CQn4diKYjMgu5kL4tT7fineYLA928w7%2Fb66ZWGClhdZ9XNbIDiXxxbHRRwGMiE9bmgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAXA%2FiMfbm14HqRctalLoF7oAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwpVMGvulJCIQqRKhMCARCAOxcIW8ubs55tMWktWVcD5tc7W8IsOv1%2F%2BaQVk99s66u8QU9Wr5%2BPR9JbtPKPxgy8NLMJTg5CIc7ZymB6AgAAAAAMAAAQAAAAAAAAAAAAAAAAACHqMy%2FzpGud0xm8UeA4Vp3%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADI2nQK8xt8P43CG5%2FdUFjG%2BpX5s97roG1gJYMUM7WuHwHawmdHSAlA8mWeNLuld3DAbFDNJ6q4nzb7rUGfeOO9jHQU%3D&product=jira).
2. Pick your Jira site and select **Get app** (or **Install**), then approve the permissions.

![The install page: Understudy for Jira, with a Get app button and the permissions it asks for](img/01-install.png)

## 2. Open Understudy and plan Maya's leave

1. In Jira, open **Apps** in the top bar, then **Understudy**.
2. The **Coverage** tab opens with a headline: 3 services rest on one person or nobody, with the worst lanes named below it. Services are listed riskiest first, each with three lanes: code, incidents and docs. Red means nobody could step in, yellow means one person.

![The Coverage tab: 3 services rest on one person or nobody, and the table of services by lane](img/02-coverage.png)

3. In the **Try it in 30 seconds** box, select **Plan Maya's leave**.

The **Plan an absence** tab opens with Maya Lindqvist, Parental leave and dates (six weeks, starting three weeks from today) filled in. Four lanes fall to one person or nobody: ledger code, ledger docs, payments-api incidents and payments-api docs. Three pages have no other editor. You can also pick several people at once.

![Plan an absence: four lanes fall to one person or nobody while Maya is away, and three pages only Maya has edited](img/03-absence.png)

## 3. Finish the core loop

1. Select **Plan the handover**. Each gap gets a task, a suggested understudy and Maya as mentor. The **After the task** column shows what each task buys: someone in practice, or progress toward it, and a handover brief below is ready to copy.
2. Choose a Jira space and select **Create 4 work items**. Fernhill's people are fictional, so the items are created unassigned, with the understudy's name in the title, due a week before the leave starts. The new keys link to Jira.
3. Open the **Shadow the next payments-api incident** item. If the **Understudy handover** panel isn't showing yet, select the apps button beside the title (**View app actions**), then **Understudy handover**; Jira keeps a new panel closed until it's opened once. The panel says which gap it closes and shows **Open**.
4. Move the item to Done, then reload it. The panel now shows **Practice**: a closed handover is counted separately from real work, and fades within weeks unless the understudy does real work in that lane. (In sample mode it stays Practice, because the sample's history never counts as new work.)
5. Back in Understudy, on **Coverage**, select **Read latest data**. Payments-api incidents now reads "1 person + 1 in practice", and the change is listed at the top. The lane stays amber and in the headline, because a closed ticket alone doesn't make it safe.

Select any count to see the pull requests, incidents and pages behind it. To keep an eye on coverage, add the **Understudy coverage** gadget to any Jira dashboard.

## 4. Optional: ask Rovo

On a site with Rovo, open **Rovo Chat**, choose the **Understudy** agent, and try a starter: "Which services are one person away from trouble?", "Maya is on leave for six weeks. What do we need to hand over?" or "Who should review the next ledger pull request?" The agent can also create the handover: it shows a draft, asks which Jira space to use, and creates nothing until you say yes.

## 5. Optional: use the tools from an outside agent (MCP)

Understudy's five tools are also available to MCP clients such as Claude Code, Cursor and VS Code, through the Atlassian MCP server. This needs Rovo on the site.

1. **Turn the tools on (org or site admin).** In admin.atlassian.com, open your site's settings, then **Connected apps**, **Understudy**. On its **Details** tab, under **Tools** ("Expose tools to MCP-compatible apps"), select **Enable tools** and confirm. They're off by default. If Understudy is listed twice (once for Jira, once for Confluence), turn tools on for both: the MCP server refuses until the Confluence install has them on.
2. **Add the server.** The URL is `https://mcp.atlassian.com/forge/884b533a-90bf-4407-a2b5-bfa1d5f67aa6`. In Claude Code:
   ```powershell
   claude mcp add --transport http understudy https://mcp.atlassian.com/forge/884b533a-90bf-4407-a2b5-bfa1d5f67aa6
   ```
3. **Sign in.** In Claude Code, run `/mcp`, choose **understudy**, and sign in with your Atlassian account (OAuth). Tools run with your permissions.
4. **Optional: add the skill.** Copy `skills/service-coverage` from the repo to `~/.claude/skills/service-coverage` so the agent knows which tool to use and to ask before creating anything.
5. **Ask:** "Who should review my ledger pull request?", "How safe is payments-api right now?" or "Is ledger safe if Maya is out next week?"

docs/BONUS-MCP.md has more prompts and what they return.

## 6. Optional: get alerts when coverage drops

Alerts are on by default, but they need an alert space, which only a Jira admin can choose: in **Settings**, **Alerts**, pick the **Alert space**. If an admin creates handover items while no alert space is set, that space becomes the alert space and the watch item is created then, and Settings warns when alerts have nowhere to go. Each night, if a lane drops to one person or nobody, Understudy comments, as the app, on one "Understudy coverage watch" work item in that space, creating it the first time. Watch that work item to get the alerts by email. A Jira admin can turn alerts off under **Settings**, **Alerts**.

## 7. Optional: load the sample into Teamwork Graph

The bundled copy is enough for everything above. To see the same company come from Teamwork Graph instead, connect the app's sample connector. Nothing is fetched from outside Atlassian.

1. Go to **Atlassian Administration** (admin.atlassian.com).
2. Select **Apps**, then your site, then **Connected apps**.
3. Find **Understudy** and select **View app details**.
4. Open the **Connections** tab.
5. Under **Teamwork Graph connectors**, select **Connect** next to **Fernhill sample**.
6. Name the connection **Fernhill sample**, accept the connector terms, and select **Connect**.

Loading takes under a minute. In Understudy, **Settings**, **Sources** says how many objects and people are in Teamwork Graph, and **Check sources** reads them back. The line under the map on the **Coverage** tab says where each lane's data came from: code and incidents from Teamwork Graph, docs from the bundled copy, because the graph keeps only pages edited in about the last 30 days.

## 8. Optional: your own data

In **Settings**, a Jira admin can switch to **This site's own data**. Understudy asks you to confirm first, because the map stays empty until you add a service map. Select **Draft from my data** to propose one from your repositories, Confluence pages and any incident-like Jira space, check it, then select **Save service map**. Code and docs come from Teamwork Graph, and incidents from Jira. With the app installed only in Jira, Teamwork Graph may not return Confluence pages; the docs lane then says "No data" and isn't counted as a gap. You can switch back to the sample at any time.

## Troubleshooting

| What you see | Why, and what to do |
|---|---|
| No Understudy agent in Rovo Chat, or MCP clients can't connect | The site doesn't have Rovo. The agent and the MCP tools need it. The Jira page works without it. |
| You can't connect the sample connector or turn on the MCP tools | Those need an organization admin. The page still works on the bundled copy of the sample. |
| The Coverage tab says "Map your services to start" | You're in live mode with no service map. Open **Settings**, select **Draft from my data** or paste a map, and save. Or switch back to the sample. |
| An MCP client connects but lists no Understudy tools | An admin hasn't turned the app's tools on for this site (step 5.1). |
| A yellow "Some data is still partial" box | A Teamwork Graph query ran out of time on the last read. Select **Read latest data** to fill in the rest. |
| The panel still says Open after you closed the item | Reload the work item. Panels load once. |
| No Understudy panel on a work item | The panel shows only on handover items Understudy created. On a new one, open it once from the apps button beside the title. |
| No coverage watch item yet | It's created with the first alert, which needs a lane to drop. Check that an **Alert space** is set in **Settings**, **Alerts**. |

## Privacy

The map shows counts, never a ranking of people. Absence planning names only the people you choose and notifies no one. Each plan is logged, and Jira admins see the last 20 in **Settings**. A Jira admin can turn absence planning off for the whole site; then the evidence lists hide names too.
