# Things only you can do

Everything in the repo is built and tested locally (`npm test`, `npm run check`). What's left needs your Atlassian login, a browser, or your judgment. In order, by PRD day.

## Today, Dec 17: get it running and run the spikes

1. **Log in to Forge.** Create an API token at id.atlassian.com, Security, API tokens, then:
   ```powershell
   npx forge login
   ```
   (The CLI is installed in the repo, so `npx forge` works without a global install.)
2. **Provision two sites.** First the free, Rovo-enabled Codegeist site, which Atlassian asks entrants to use instead of a trial (setup steps at codegeist2026.devpost.com/resources):
   ```powershell
   npx forge site provision
   ```
   Then a plain free developer site from go.atlassian.com/cloud-dev, with no Rovo. You need to be org admin on both, because apps with Teamwork Graph scopes need an org admin to install.
3. **Register on Devpost** at codegeist2026.devpost.com if you haven't. Only the first 300 eligible submissions get swag and 11,371 people have registered, so plan to submit as soon as the install link works (see step 21). You can keep editing until the deadline.
4. **Register the app.** This replaces the placeholder `app.id` in `manifest.yml`. Commit the change. The UUID at the end of the new ID is the `<appId>` in the MCP server URL.
   ```powershell
   npx forge register
   ```
5. **Deploy and install on the demo site.**
   ```powershell
   npx forge deploy
   ```
   ```powershell
   npx forge install --product jira --site <your-demo-site>.atlassian.net
   ```
6. **Connect the sample.** Atlassian Administration, Apps, pick the site, Connected apps, Understudy, View app details, Connections tab, Teamwork Graph connectors, Connect. Name it "Fernhill sample". Then open Jira, Apps, Understudy, Settings tab, and read the "Sources" line: it should say `done, 410 objects and 12 people loaded`. If objects were rejected, the errors are listed there: send them to me (spike 3).
7. **Save the Teamwork Graph queries** (new apps can't send raw Cypher). Print them:
   ```powershell
   npm run queries
   ```
   For each one: open teamwork-graph.atlassian.com/query-builder, paste the Cypher, validate it, submit it against the Understudy app, and copy the `queryKey`. Then set it for both environments, for example:
   ```powershell
   npx forge variables set TWG_Q_PR_AUTHORS <queryKey>
   ```
   ```powershell
   npx forge variables set --environment production TWG_Q_PR_AUTHORS <queryKey>
   ```
   Redeploy after setting variables. If the Query Builder rejects a query, send me the error: the relationship names come from the docs and are unverified against real data.
8. **Run spikes 1 and 2 from inside the app.** Settings tab, "Check sources". Each saved query reports its row count or error. On the Coverage tab, the source line says "Code from Teamwork Graph" once the graph returns at least 90% of the sample. Send me the per-query lines either way. If a query errors on a field name, the selection set is in `src/backend/graph.js` (`NODE_FIELDS`).
9. **Run spike 4 (the demo site's own data).** In Settings, switch to "This site's own data" (it asks you to confirm), then select **Draft from my data** and check what it proposes. If it finds nothing, paste a map by hand. To fill it in, look at what the seeded site has: the JSM project keys, the Confluence space keys, and any connected repos. Example:
   ```json
   [{ "id": "payments-api", "repos": ["acme/payments-api"], "incidentJql": "project = OPS AND issuetype = Incident", "confluenceSpaces": ["PAY"] }]
   ```
   Tell me what the seed contains and what the draft proposed, and I'll write a real map for it. Switch back to the sample when you're done.
10. **Repeat steps 5 and 6 on the free developer site** to confirm the graph path works without Rovo (spike 1), and that the page works with no agent and no MCP.

## Dec 18 to 20: check the loop end to end

11. **Walk the core loop on the demo site.** Select "Plan Maya's leave" and check that it shows four gaps, then create the handover items in a test space. Open the payments-api incidents item: the Understudy handover panel should say Open. Close it, reload: the panel should say Practice. On Coverage, select "Read latest data": the cell should move from 1 person to 2 people with "1 in practice", and the change should show at the top. The issue-event trigger does the recompute; if it doesn't fire, `npx forge logs` will show why.
12. **Try the Rovo agent.** Rovo Chat, choose Understudy, then ask the four conversation starters. For "Create the handover for Maya in the OPS space", check that it shows the draft and waits for your yes before creating anything, and that it skips gaps already in progress. Use a space key that exists on your site.
13. **Turn on the MCP tools and try them.** In admin.atlassian.com: Apps, Sites, pick the demo site, Connected apps, Understudy, Tools, and turn the tools on. They're off by default and set per site, and judges will need to do the same (it's step 5 of docs/INSTALL.md). Then:
    ```powershell
    claude mcp add --transport http understudy https://mcp.atlassian.com/forge/<appId>
    ```
    Run `/mcp` in Claude Code and sign in. Copy `skills/service-coverage` to `~/.claude/skills/service-coverage`, then ask "How safe is payments-api right now?" Send me the exact tool names the client shows, and anything that differs from docs/BONUS-MCP.md (the URL, the admin path, the sign-in).
14. **Decide how to show "Counts in full" in the video.** Be aware of a limit of sample mode: "real work" there comes from the bundled data, which is rebased to today on every read. An item counts in full only when its understudy has sample work in that lane dated after the item was created. None of Maya's four understudies has that soon enough: their latest sample work in those lanes is 35 days old (Diego, ledger code), 44 days (Ben, payments-api incidents), 70 days (Tomás, payments-api docs), or there is none (Fatima, ledger docs). So no sample item will show "Counts in full" before Dec 21. Two options:
    - **Narrate it** (the script's fallback): hold on the Practice panel or the handover list and say the line. This is honest and costs nothing.
    - **Stage it in live mode** on a second site with your own data (step 9's map): create a handover from the plan, close it, then give the understudy named on it real work in that lane (for incidents, assign them a new incident that matches the service's incident JQL). Select "Read latest data" and reopen the item: the panel should say "Counts in full". Record that shot and cut it in.
15. **Publish the skill openly.** The MCP bonus mentions open-source skill files, but this repo is private and has no license. Either make the repo public, or put `skills/service-coverage` in a small public repo. Add a license file (MIT or Apache-2.0 are common for this) and update the link in docs/BONUS-MCP.md.
16. **Update the Forge CLI and ship production, before Jan 5, 2027.** From Jan 5, Atlassian blocks deploys of apps with `rovo:mcp` or `rovo:skill` that lack `app.rovo` metadata (docs/RULES.md). Update the CLI, then lint:
    ```powershell
    npm install --save-dev @forge/cli@latest
    ```
    ```powershell
    npx forge lint
    ```
    The CLI update also brings the newer `@forge/manifest` validator that `npm run check` uses, so run `npm run check` too. If either asks for `app.rovo`, send me the message and I'll add it. Commit the updated package files. Then:
    ```powershell
    npx forge deploy --environment production
    ```
    In the developer console, open the app's Distribution page, set it to Sharing, and copy the install link.
17. **Run docs/INSTALL.md twice and time it.** Once on the demo site after a full uninstall, once on the free developer site. Check that steps 2 and 3 work before you touch the optional steps. Take the screenshots the guide asks for and add them to `docs/img/`.
18. **Submit the Marketplace listing.** Follow docs/MARKETPLACE.md: partner profile, listing copy, screenshots, privacy policy page, Free pricing, then submit. Copy the review ticket link. Then test the install link again in a private window, because I couldn't confirm that listing doesn't affect sharing.

## Dec 21: submit

19. **Record the video** from docs/VIDEO-SCRIPT.md: 4:15 (never past 4:40), no music, fictional names only, no outside logos. Reset first as the production notes say. For the MCP beat, record Claude Code in a terminal with the welcome banner cleared. Upload it to YouTube as Public.
20. **Check the three sourced numbers** in docs/DESCRIPTION.md against the original sources. They come from the PRD; I haven't verified them. The video's statistics card uses the same two sources.
21. **Submit**, as early as you have a working install link and video. Edits stay open until Dec 22, 12:00 pm PT.
    - Category: Apps for Software Teams, with a one-line reason, for example "context for managers to see who can step in on each service".
    - Bonuses: you may select several. Select Best apps with Teamwork Graph integration, Best Agents (Rovo/Assignable), Best app with Atlassian MCP, and Best Marketplace published app. A submission can win only one bonus.
    - Write-ups: Teamwork Graph = docs/BONUS-TEAMWORK-GRAPH.md, Agents = docs/BONUS-AGENTS.md, MCP = docs/BONUS-MCP.md (plus the public link to the skill from step 15), Marketplace = the review ticket link from step 18 (or the listing link if it's approved).
    - Paste docs/DESCRIPTION.md, docs/TECHNOLOGY.md and docs/INSTALL.md, plus the install link and the video link. Replace `<appId>` in the INSTALL MCP step with the real one.
    - Fields the PRD didn't plan for: the **App ID** from the developer console, the project start date (Dec 17, 2026), the Forge feedback and **AI tools** questions (answer honestly that you built with Claude Code), the survey questions and the eligibility checkboxes. See docs/RULES.md.

## After submitting

22. **Freeze production** except for fixes, and smoke-test weekly through Feb 3, 2027: install link, map, Plan Maya's leave, handover, issue panel, recompute, the Rovo agent, the MCP tools, and the connector. Any deploy from Jan 5 on must include `app.rovo`. Watch the Teamwork Graph changelog for breaking changes, and the Marketplace review ticket for questions.

## Known gaps

Found while writing the docs. None blocks the demo, but each is worth a fix if there's time.

- **Deleted handover items stay "in progress".** When a handover work item is deleted in Jira, Understudy's record of it stays open (the delete event finds no issue and leaves the record as it was). The plan then shows that gap as "In progress" with the deleted key, and neither the page nor the agent creates a new item for it. Until this is fixed, don't reset the demo by deleting items; check the Handover plan instead, and ask me for a fix or use a fresh install.
- **Rebasing can make old sample work count as "real work after" a handover.** The sample slides forward to today on every read, so sample work that was 35 days old when an item was created looks newer than the item 35 days later. For example, a ledger code item for Diego created on Dec 18 would flip to "Counts in full" around Jan 22, during judging, with no real work behind it. It only affects sample mode.

## Built on documented but untested assumptions

Each of these will either work or fail with a clear error in Settings or in `npx forge logs`, and none of them blocks the demo, because the bundled sample is always the fallback.

- **Query result fields.** `NODE_FIELDS` in `src/backend/graph.js` selects fields from the object-type reference (for example ThirdPartyUser `externalId`, ExternalPullRequest `thirdPartyId`). If a field name is wrong, the whole query errors, and Settings shows the GraphQL error code.
- **Relationship names for connector-ingested people.** The docs list `external_user_created_external_pull_request` and `atlassian_user_reviewed_pull_requests`. I haven't confirmed that reviewers sent by a connector produce the second one. If they don't, the code lane falls back to the bundled copy.
- **Unanchored `MATCH`.** Each saved query starts `MATCH (u)-[...]->(x)` without a fixed start node. If the graph insists on an anchor, the queries need a `$param`; send me the error.
- **`containerKey.value` for pull requests** is sent as `{ entityId: "repo-<service>" }`. If PRs are rejected, the ingest errors in Settings will say which field is wrong.
- **Event and action payloads.** The issue trigger reads `event.issue.id`, and the Rovo actions read `payload.service`, `payload.person` and `payload.space`. These match the current docs, but I haven't watched them in the logs.
- **MCP details.** The server URL, the admin path to turn tools on, and how tool names appear in clients come from Atlassian's `rovo:mcp` docs (a Preview feature). Step 13 checks them.
- **Rovo confirmation for CREATE.** The agent prompt and the skill ask for a yes before `create-handover-items`. Rovo may add its own confirmation for CREATE actions; either way is fine, but check what it looks like before recording.
