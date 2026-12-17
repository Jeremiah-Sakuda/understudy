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
2b. **Register on Devpost** at codegeist2026.devpost.com if you haven't. Only the first 300 eligible submissions get swag and 11,371 people have registered, so plan to submit as soon as the install link works (see step 16). You can keep editing until the deadline.
3. **Register the app.** This replaces the placeholder `app.id` in `manifest.yml`. Commit the change.
   ```powershell
   npx forge register
   ```
4. **Deploy and install on the demo site.**
   ```powershell
   npx forge deploy
   ```
   ```powershell
   npx forge install --product jira --site <your-demo-site>.atlassian.net
   ```
5. **Connect the sample.** Atlassian Administration, Apps, pick the site, Connected apps, Understudy, View app details, Connections tab, Teamwork Graph connectors, Connect. Name it "Fernhill sample". Then open Jira, Apps, Understudy, Settings tab, and read the "Sources" line: it should say `done, 410 objects and 12 people loaded`. If objects were rejected, the errors are listed there: send them to me (spike 3).
6. **Save the Teamwork Graph queries** (new apps can't send raw Cypher). Print them:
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
7. **Run spikes 1 and 2 from inside the app.** Settings tab, "Read data again". Each saved query reports its row count or error. On the Coverage tab, the source line says "Code from Teamwork Graph" once the graph returns at least 90% of the sample. Send me the per-query lines either way. If a query errors on a field name, the selection set is in `src/backend/graph.js` (`NODE_FIELDS`).
8. **Run spike 4 (the demo site's own data).** In Settings, switch to "This site's own data", then paste a service map. To fill it in, look at what the seeded site has: the JSM project keys, the Confluence space keys, and any connected repos. Example:
   ```json
   [{ "id": "payments-api", "repos": ["acme/payments-api"], "incidentJql": "project = OPS AND issuetype = Incident", "confluenceSpaces": ["PAY"] }]
   ```
   Tell me what the seed contains and I'll write a real map for it.
9. **Repeat steps 4 and 5 on the free developer site** to confirm the graph path works without Rovo (spike 1).

## Dec 18 to 20: check the loop end to end

10. **Walk the core loop on the demo site.** Check that the Maya what-if shows four gaps, then create the handover items in a test project. Close the payments-api incidents item and confirm the cell moves from 1 person to 2 people. The change should also show on the Coverage tab. The issue-event trigger does the recompute; if it doesn't fire, `npx forge logs` will show why.
11. **Try the Rovo agent.** Rovo Chat, choose Understudy, then ask the three conversation starters.
12. **Ship production.**
    ```powershell
    npx forge deploy --environment production
    ```
    Then, in the developer console, open the app's Distribution page, set it to Sharing, and copy the install link.
13. **Run docs/INSTALL.md twice and time it.** Once on the demo site after a full uninstall, once on the free developer site. Take the screenshots the guide asks for and add them to `docs/img/`.

## Dec 21: submit

14. **Record the video** from docs/VIDEO-SCRIPT.md: 4:40, no music, fictional names only, no outside logos. Upload it to YouTube as Public.
15. **Check the three sourced numbers** in docs/DESCRIPTION.md against the original sources. They come from the PRD; I haven't verified them.
16. **Submit**, as early as you have a working install link and video. Edits stay open until Dec 22, 12:00 pm PT.
    - Category: Apps for Software Teams, with a one-line reason, for example "context for managers to see who can step in on each service".
    - Bonuses: Best apps with Teamwork Graph integration, and Best Agents (Rovo/Assignable). A submission can win only one bonus.
    - Paste docs/DESCRIPTION.md, docs/TECHNOLOGY.md, docs/BONUS-TEAMWORK-GRAPH.md, docs/BONUS-AGENTS.md and docs/INSTALL.md, plus the install link and the video link.
    - Fields the PRD didn't plan for: the **App ID** from the developer console, the project start date (Dec 17, 2026), the Forge feedback and **AI tools** questions (answer honestly that you built with Claude Code), the survey questions and the eligibility checkboxes. See docs/RULES.md.

## After submitting

17. **Freeze production** except for fixes, and smoke-test weekly through Feb 3, 2027: install link, connector, map, what-if, handover, recompute. Watch the Teamwork Graph changelog for breaking changes.

## Built on documented but untested assumptions

Each of these will either work or fail with a clear error in Settings or in `npx forge logs`, and none of them blocks the demo, because the bundled sample is always the fallback.

- **Query result fields.** `NODE_FIELDS` in `src/backend/graph.js` selects fields from the object-type reference (for example ThirdPartyUser `externalId`, ExternalPullRequest `thirdPartyId`). If a field name is wrong, the whole query errors, and Settings shows the GraphQL error code.
- **Relationship names for connector-ingested people.** The docs list `external_user_created_external_pull_request` and `atlassian_user_reviewed_pull_requests`. I haven't confirmed that reviewers sent by a connector produce the second one. If they don't, the code lane falls back to the bundled copy.
- **Unanchored `MATCH`.** Each saved query starts `MATCH (u)-[...]->(x)` without a fixed start node. If the graph insists on an anchor, the queries need a `$param`; send me the error.
- **`containerKey.value` for pull requests** is sent as `{ entityId: "repo-<service>" }`. If PRs are rejected, the ingest errors in Settings will say which field is wrong.
- **Event and action payloads.** The issue trigger reads `event.issue.id`, and the Rovo actions read `payload.service` and `payload.person`. These match the current docs, but I haven't watched them in the logs.
