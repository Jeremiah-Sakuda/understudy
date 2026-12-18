# Things only you can do

Everything in the repo is built and tested locally (`npm test`, `npm run check`). What's left needs your Atlassian login, a browser, or your judgment. In order, by PRD day.

## Today, Dec 17: get it running and run the spikes

1. **Log in to Forge.** On this machine `forge login` reports success but can't save its credentials file, so the CLI runs through `scripts/forge.sh`, which reads your email (line 1) and API token (line 2) from `~/.forge-cred`, for example `sh scripts/forge.sh deploy`. Original step: Create an API token at id.atlassian.com, Security, API tokens, then:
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
4. **Register the app.** This replaces the placeholder `app.id` in `manifest.yml`. Commit the change. The UUID at the end of the new ID is the `884b533a-90bf-4407-a2b5-bfa1d5f67aa6` in the MCP server URL.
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
6. **Connect the sample: done Dec 18.** Connected on the demo site (Atlassian Administration, the site, Connected apps, Understudy, View app details, Connections, Teamwork Graph connectors, Connect, "Fernhill sample"). Spike 3 found three rejections, now fixed: pull requests key their repository by `repositoryId`, the sample emails needed a real-looking domain (`fernhill.example.com`), and the work-item subtype is the uppercase enum `INCIDENT`. Settings now reads `done, 410 objects and 12 people loaded`. To reload after a connector change, open the same Connections tab, select Update, then Save.
7. **Save the Teamwork Graph queries: done Dec 18.** All six are saved in the Query Builder against Understudy, and their keys are set as `TWG_Q_*` variables in development and production. What the Query Builder showed on the demo site:
   - PR authorship is a relationship (`external_user_created_external_pull_request`, 320 rows on the sample).
   - Reviewers, document authors and editors, and incident assignees are fields on the objects, not relationships (the relationship versions returned 0 rows), so PR_REVIEWERS, DOCUMENTS and WORK_ITEMS query the objects (`RETURN x`) and read people from the fields.
   - `atlassian_user_contributed_to_confluence_page` works on real Confluence data (275 rows on the demo site).
   If you ever re-save a query, print the current Cypher with `npm run queries`, then `sh scripts/forge.sh variables set -e production TWG_Q_<NAME> <queryKey>` and redeploy.
8. **Spikes 1 and 2 from inside the app: done Dec 18.** Settings, Check sources now reads `PULL_REQUESTS: 733 rows` (320 authors, 413 reviewers), `DOCUMENTS: 27 rows`, `WORK_ITEMS: 45 rows`, and the Coverage source line says "Code from Teamwork Graph. Incidents from Teamwork Graph. Docs from the sample bundled with the app." What it took:
   - The gateway wants an operation name shaped `company_operation`, pages of at most 25, and a pull request's `status` (an enum) aliased so it doesn't clash with a work item's (a string).
   - Run by the app, the authorship relationship returned 0 rows (320 in the Query Builder): outside users as a relationship's person are dropped, while the same users as fields come through. So one PULL_REQUESTS query (`TWG_Q_PULL_REQUESTS`, the saved "Understudy PR_REVIEWERS" key) reads both authors and reviewers from fields. `TWG_Q_PR_AUTHORS` and `TWG_Q_PR_REVIEWERS` are no longer read.
   - The graph returns only documents updated in roughly the last 30 days (10 of the sample's 30), so docs stay bundled in sample mode. In live mode, pages nobody touched for a month drop out of the graph.
   - A burst of Query Builder runs earned `PERMISSION_RATE_LIMITED` on every app query for over five minutes; it had cleared a few hours later. The app retries briefly, and if every query fails it adds one-page probes to the report.
9. **Run spike 4 (the demo site's own data).** In Settings, switch to "This site's own data" (it asks you to confirm), then select **Draft from my data** and check what it proposes. If it finds nothing, paste a map by hand. To fill it in, look at what the seeded site has: the JSM project keys, the Confluence space keys, and any connected repos. Example:
   ```json
   [{ "id": "payments-api", "repos": ["acme/payments-api"], "incidentJql": "project = OPS AND issuetype = Incident", "confluenceSpaces": ["PAY"] }]
   ```
   Tell me what the seed contains and what the draft proposed, and I'll write a real map for it. Switch back to the sample when you're done.
10. **Repeat steps 5 and 6 on the free developer site** to confirm the graph path works without Rovo (spike 1), and that the page works with no agent and no MCP.

## Dec 18 to 20: check the loop end to end

11. **Walk the core loop on the demo site.** Select "Plan Maya's leave" and check that it shows four gaps under a heading with the dates and "parental leave". Select "Plan the handover" and check the "After the task" column (Ben and Tomás close their gaps; Diego 76%, Fatima 67%) and the handover brief. Create the handover items in a test space, then open one in Jira and check the due date (a week before the leave starts) and that the description names the dates. Open the payments-api incidents item: the Understudy handover panel should say Open. Close it, reload: the panel should say Practice. Open any other work item: the panel should not appear. On Coverage, select "Read latest data": the cell should move from 1 person to 2 people with "1 in practice", and the change should show at the top. In Settings, check the absence-plan log shows the reason and dates. The issue-event trigger does the recompute; if it doesn't fire, `npx forge logs` will show why.
12. **Try the Rovo agent.** Rovo Chat, choose Understudy, then ask the five conversation starters, and "What if Maya and Ben are both out?". For "Create the handover for Maya in the OPS space", check that it shows the draft (ending with a draft code) and waits for your yes before creating anything, that it passes the draft code, and that it skips gaps already in progress. Use a space key that exists on your site. In `npx forge logs`, check that the create call's payload includes `draft`.
13. **Turn on the MCP tools and try them.** In admin.atlassian.com: Apps, Sites, pick the demo site, Connected apps, Understudy, Tools, and turn the tools on. They're off by default and set per site, and judges will need to do the same (it's step 5 of docs/INSTALL.md). Then:
    ```powershell
    claude mcp add --transport http understudy https://mcp.atlassian.com/forge/884b533a-90bf-4407-a2b5-bfa1d5f67aa6
    ```
    Run `/mcp` in Claude Code and sign in. Copy `skills/service-coverage` to `~/.claude/skills/service-coverage`, then ask "How safe is payments-api right now?" and "Who should review my ledger pull request?" Send me the exact tool names the client shows, and anything that differs from docs/BONUS-MCP.md (the URL, the admin path, the sign-in).
14. **Check the nightly alerts.** The app comments as itself, so first check that the app's user can browse, create work items and add comments in the default space (the space's permission scheme; apps usually get these through the "atlassian-addons-project-access" role). Set a default space in Settings and leave **Alerts** on. Then wait a night: `npx forge logs` should show a "Nightly recompute" line with an `alert` result and no error (I found no CLI command that runs a scheduled trigger on demand). The first night only records a baseline. To see a real comment, make a lane drop after that (for example, delete a closed handover item that was keeping a lane at two) and wait for the next night. When a comment does appear, it's on the "Understudy coverage watch" work item in the default space, for example "payments-api: only one person now could take an incident (was 2 people)." Watch the item to check the email arrives.
15. **Publish the skill openly.** The MCP bonus mentions open-source skill files, but this repo is private and has no license. Either make the repo public, or put `skills/service-coverage` in a small public repo. Add a license file (MIT or Apache-2.0 are common for this) and update the link in docs/BONUS-MCP.md.
16. **Update the Forge CLI and ship production, before Jan 5, 2027.** From Jan 5, Atlassian blocks deploys of apps with `rovo:mcp` or `rovo:skill` that lack `app.rovo` metadata (docs/RULES.md). Update the CLI, then lint:
    ```powershell
    npm install --save-dev @forge/cli@latest
    ```
    ```powershell
    npx forge lint
    ```
    Status on Dec 18: `forge lint` warns that `app.rovo` is required, but the latest CLI (16.2.0) still rejects it as an unknown property, so it can't be added yet. It isn't enforced until Jan 5. When a newer CLI accepts it, add this under `app:` in `manifest.yml` (tag at most 8 characters, description at most 100, keywords at most 50 combined), then run `npm run check`:
    ```yaml
      rovo:
        tag: ustudy
        description: Service coverage for Jira, who could step in, absence plans, handovers and PR reviewers
        keywords:
          - service-coverage
          - handover
          - absence
          - reviewers
    ``` Commit the updated package files. Then:
    ```powershell
    npx forge deploy --environment production
    ```
    In the developer console, open the app's Distribution page, set it to Sharing, and copy the install link.
17. **Run docs/INSTALL.md twice and time it.** Once on the demo site after a full uninstall, once on the free developer site. Check that steps 2 and 3 work before you touch the optional steps. Take the screenshots the guide asks for and add them to `docs/img/`.
18. **Submit the Marketplace listing.** Follow docs/MARKETPLACE.md: partner profile, listing copy, screenshots, privacy policy page, Free pricing, then submit. Copy the review ticket link. Then test the install link again in a private window, because I couldn't confirm that listing doesn't affect sharing.

## Dec 21: submit

19. **Record the video** from docs/VIDEO-SCRIPT.md: about 3:50 (never past 4:15), no music, fictional names only, no outside logos. Reset first as the production notes say. In sample mode a closed item stays Practice by design, so say the full-credit line over the Practice panel. For the MCP beat, record Claude Code in a terminal with the welcome banner cleared. Upload it to YouTube as Public.
20. **Sourced numbers: checked on Dec 18.** The truck-factor figures were wrong in the PRD (46% and 28%); the paper says 34% have a truck factor of one and 31% of two, and the docs and video card now say so. Panopto's 42% and $47M match its 2018 release (the $47M is a modeled cost for a business of about 17,700 people). CodeScene's "two or three developers" is from its own terminology page. Nothing left to do here.
21. **Submit**, as early as you have a working install link and video. Edits stay open until Dec 22, 12:00 pm PT.
    - Category: Apps for Software Teams, with a one-line reason, for example "context for managers to see who can step in on each service".
    - Bonuses: you may select several. Select Best apps with Teamwork Graph integration, Best Agents (Rovo/Assignable), Best app with Atlassian MCP, and Best Marketplace published app. A submission can win only one bonus.
    - Write-ups: Teamwork Graph = docs/BONUS-TEAMWORK-GRAPH.md, Agents = docs/BONUS-AGENTS.md, MCP = docs/BONUS-MCP.md (plus the public link to the skill from step 15), Marketplace = the review ticket link from step 18 (or the listing link if it's approved).
    - Paste docs/DESCRIPTION.md, docs/TECHNOLOGY.md and docs/INSTALL.md, plus the install link and the video link.
    - Fields the PRD didn't plan for: the **App ID** from the developer console, the project start date (Dec 17, 2026), the Forge feedback and **AI tools** questions (answer honestly that you built with Claude Code), the survey questions and the eligibility checkboxes. See docs/RULES.md.

## After submitting

22. **Freeze production** except for fixes, and smoke-test weekly through Feb 3, 2027: install link, map, Plan Maya's leave, handover, issue panel, recompute, the coverage watch item, the Rovo agent, the MCP tools (including suggest-reviewers), and the connector. Any deploy from Jan 5 on must include `app.rovo`. Watch the Teamwork Graph changelog for breaking changes, and the Marketplace review ticket for questions.

## Known gaps

Found while writing the docs. None blocks the demo, but each is worth a fix if there's time.

- **The issue panel shows only on items created by this version.** It needs the `understudy.handover` issue property, which the app sets when it creates an item. Handover items created before this version don't have it, so their panel won't appear; create fresh items for the demo.
- **In sample mode, nothing turns Practice into "Counts in full".** The bundled history is re-dated to today on every read, so it never counts as new work after a handover. This is deliberate (it used to make old sample work flip items to full credit during judging). Full credit needs new work in live data.

- **Teamwork Graph drops documents untouched for about 30 days.** Live docs coverage from the graph therefore sees recent editors only; a page that hasn't been touched in a month counts as nobody keeping it current, which is arguably the right reading, but it is a platform limit rather than a choice. Confluence pages come through `CONFLUENCE_CONTRIBUTORS`, which worked on the demo site's real pages (275 rows in the Query Builder).

Deleting handover items is a fine way to reset the demo: the delete event removes Understudy's record, and the page also drops items Jira reports as gone, so the gap can be planned again.

## Built on documented but untested assumptions

Each of these will either work or fail with a clear error in Settings or in `npx forge logs`, and none of them blocks the demo, because the bundled sample is always the fallback.

- **Query result fields.** `NODE_FIELDS` in `src/backend/graph.js` selects fields from the object-type reference (for example ThirdPartyUser `externalId`, ExternalPullRequest `thirdPartyId`). If a field name is wrong, the whole query errors, and Settings shows the GraphQL error code.
- **Relationship names for connector-ingested people.** The docs list `external_user_created_external_pull_request` and `atlassian_user_reviewed_pull_requests`. I haven't confirmed that reviewers sent by a connector produce the second one. If they don't, the code lane falls back to the bundled copy.
- **Unanchored `MATCH`.** Each saved query starts `MATCH (u)-[...]->(x)` without a fixed start node. If the graph insists on an anchor, the queries need a `$param`; send me the error.
- **`containerKey.value` for pull requests** is sent as `{ entityId: "repo-<service>" }`. If PRs are rejected, the ingest errors in Settings will say which field is wrong.
- **The issue-event filter.** The trigger only fires for work items labelled `understudy` (`event.issue.fields.labels.includes('understudy')`), so Understudy isn't invoked on every issue update. If Jira can't evaluate that expression, `onError: RECEIVE_AND_LOG` lets events through and logs it; the handler still ignores items that aren't handover items. Check `npx forge logs` once after closing a handover item. Removing the label from an item stops Understudy tracking it.
- **Event and action payloads.** The issue trigger reads `event.issue.id` and `event.eventType`, and the Rovo actions read `payload.service`, `payload.person`, `payload.space` and `payload.draft`. These match the current docs, but I haven't watched them in the logs.
- **The panel's display condition.** `displayConditions` with `entityPropertyEqualTo` on the issue property `understudy.handover` = `'true'`. If the panel never shows, even on new handover items, the condition's value format is the likely cause; step 11 checks it.
- **MCP details.** The server URL, the admin path to turn tools on, and how tool names appear in clients come from Atlassian's `rovo:mcp` docs (a Preview feature). Step 13 checks them.
- **Rovo confirmation for CREATE.** The agent prompt and the skill ask for a yes before `create-handover-items`. Rovo may add its own confirmation for CREATE actions; either way is fine, but check what it looks like before recording.
