# Things only you can do

Everything in the repo is built and tested locally (`npm test`, `npm run check`). What's left needs your Atlassian login, a browser, or your judgment. In order, by PRD day.

## What's left (updated Dec 21)

1. **Create a free developer site** (go.atlassian.com/cloud-dev), create any Jira space on it, and run docs/INSTALL.md there with the install link. Time it. (Steps 10 and 17.)
2. ~~Try the MCP tools~~: done Dec 21. (Step 13.)
3. **Record the video.** The demo was reset on Dec 21: OPS-1 to OPS-4 and OPS-6 deleted, OPS-5 kept, headline back to 3 services. (Step 19.)
4. **Submit on Devpost before Dec 22, 12:00 pm PT.** (Step 21.)
5. ~~Look at OPS-5 for the nightly alert~~: done Dec 21. (Step 14.)
6. **By Jan 5:** add `app.rovo` once the Forge CLI accepts it, or don't deploy after that date. (Step 16.)

The rest of this file is the detail and the record of what was checked.

## Dec 17: get it running and run the spikes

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
8. **Spikes 1 and 2 from inside the app: done Dec 18.** Settings, Check sources now reads `PULL_REQUESTS: 733 rows` (320 authors, 413 reviewers), `DOCUMENTS: 37 rows`, `WORK_ITEMS: 45 rows`, and the Coverage source line says "Code from Teamwork Graph. Incidents from Teamwork Graph. Docs from the sample bundled with the app." What it took:
   - The gateway wants an operation name shaped `company_operation`, pages of at most 25, and a pull request's `status` (an enum) aliased so it doesn't clash with a work item's (a string).
   - Run by the app, the authorship relationship returned 0 rows (320 in the Query Builder): outside users as a relationship's person are dropped, while the same users as fields come through. So one PULL_REQUESTS query (`TWG_Q_PULL_REQUESTS`, the saved "Understudy PR_REVIEWERS" key) reads both authors and reviewers from fields. `TWG_Q_PR_AUTHORS` and `TWG_Q_PR_REVIEWERS` are no longer read.
   - The graph returns only documents updated in roughly the last 30 days (10 of the sample's 30), so docs stay bundled in sample mode. In live mode, pages nobody touched for a month drop out of the graph.
   - A burst of Query Builder runs earned `PERMISSION_RATE_LIMITED` on every app query for over five minutes; it had cleared a few hours later. The app retries briefly, and if every query fails it adds one-page probes to the report.
9. **Spike 4 (the demo site's own data): done Dec 19.** "Draft from my data" proposed five services from the `fernhill/*` repositories, with incidents looked up in the ITO space. Saved and read live, code and docs came from Teamwork Graph. The site has no matching incidents, so that lane shows "No data". The run found and fixed four bugs: handover items could be counted as incidents, the draft picked the handover space for incidents, a lane with no data read as "nobody", and newest rows were chosen by id, which Forge SQL doesn't hand out in time order. The site is back on the sample.
10. **Repeat steps 5 and 6 on the free developer site** to confirm the graph path works without Rovo (spike 1), and that the page works with no agent and no MCP.

## Dec 18 to 20: check the loop end to end

11. **Walk the core loop: done Dec 19** in the OPS space ("Fernhill Ops", made for this). Four gaps, the plan (Diego 76%, Fatima 67%, Ben and Tomás close theirs), four work items due Jan 2, the panel going from Open to Practice, 1 person to 2 people on Coverage, the trigger, and the log all work. Reopening an item takes it back to 1 person within seconds.
12. **Try the Rovo agent: done Dec 19.** All five starters, "Maya and Ben both out" and creating items from chat work, and Rovo shows its own confirmation card before creating. In one fresh chat the agent went to that card without showing the draft first, so for the video ask "Maya is on leave for six weeks. What do we need to hand over?" first, then ask it to create the items. The agent picker lists two Understudy agents; the first (yellow) one is the one tested.
13. **Turn on the MCP tools and try them: done Dec 21.** Tools must be turned on for **both** of the app's installs on the site, Jira and Confluence: with only Jira on, the server answered "not allowed to expose its tools over the external MCP endpoint on this site". Claude Code lists the tools as `get-service-coverage_development`, `suggest-reviewers_development` and so on (the suffix is the environment). "How safe is payments-api right now?" and "Who should review my ledger pull request?" both answer correctly (ledger: Maya to review, Diego as second reviewer). The sign-in page asks you to pick the site from a dropdown before Accept turns on.
14. **Check the nightly alerts: done Dec 21.** With OPS-3 closed, a run recorded payments-api incidents at 2 people; after reopening it, the next run commented on OPS-5: "payments-api: only one person now could take an incident (was 2 people)." Each install (Jira, Confluence) runs its own schedule; only the Jira one has the alert settings.
15. **Publish the skill openly: done Dec 19.** The repo is public with an MIT license, and docs/BONUS-MCP.md links the skill.
16. **Production: shipped Dec 19 (2.2.0), with sharing on and the install link in docs/INSTALL.md. Still open: `app.rovo`, before Jan 5, 2027.** From Jan 5, Atlassian blocks deploys of apps with `rovo:mcp` or `rovo:skill` that lack `app.rovo` metadata (docs/RULES.md). Update the CLI, then lint:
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
    ```
    Commit the updated package files. Then:
    ```powershell
    npx forge deploy --environment production
    ```
17. **Run docs/INSTALL.md on the free developer site and time it.** The install page opens with the right name, permissions, support contact and privacy policy, and steps 2 and 3 were checked on the demo site, which runs the same code. What nobody has done yet is install production on a clean site, so do this before you submit. Screenshots are in `docs/img/`.
18. **Marketplace listing: skipped (your decision, Dec 19).** Don't select the Marketplace bonus. docs/MARKETPLACE.md stays in case you change your mind.

## Dec 21: submit

19. **Record the video** from docs/VIDEO-SCRIPT.md: about 3:50 (never past 4:15), no music, fictional names only, no outside logos. Reset first as the production notes say: on the demo site, delete OPS-1 to OPS-4 and OPS-6 (keep OPS-5, the alert watch item), then open Understudy, which forgets the deleted items. The headline should say 3 services. In sample mode a closed item stays Practice by design, so say the full-credit line over the Practice panel. For the MCP beat, record Claude Code in a terminal with the welcome banner cleared. Upload it to YouTube as Public.
20. **Sourced numbers: checked on Dec 18.** The truck-factor figures were wrong in the PRD (46% and 28%); the paper says 34% have a truck factor of one and 31% of two, and the docs and video card now say so. Panopto's 42% and $47M match its 2018 release (the $47M is a modeled cost for a business of about 17,700 people). CodeScene's "two or three developers" is from its own terminology page. Nothing left to do here.
21. **Submit**, as early as you have a working install link and video. Edits stay open until Dec 22, 12:00 pm PT.
    - Category: Apps for Software Teams, with a one-line reason, for example "context for managers to see who can step in on each service".
    - Bonuses: you may select several. Select Best apps with Teamwork Graph integration, Best Agents (Rovo/Assignable), and Best app with Atlassian MCP. A submission can win only one bonus.
    - Write-ups: Teamwork Graph = docs/BONUS-TEAMWORK-GRAPH.md, Agents = docs/BONUS-AGENTS.md, MCP = docs/BONUS-MCP.md (plus the public link to the skill from step 15).
    - Paste docs/DESCRIPTION.md, docs/TECHNOLOGY.md and docs/INSTALL.md, plus the install link and the video link.
    - Fields the PRD didn't plan for: the **App ID** from the developer console, the project start date (Dec 17, 2026), the Forge feedback and **AI tools** questions (answer honestly that you built with Claude Code), the survey questions and the eligibility checkboxes. See docs/RULES.md.

## After submitting

22. **Freeze production** except for fixes, and smoke-test weekly through Feb 3, 2027: install link, map, Plan Maya's leave, handover, issue panel, recompute, the coverage watch item, the Rovo agent, the MCP tools (including suggest-reviewers), and the connector. Any deploy from Jan 5 on must include `app.rovo`. Watch the Teamwork Graph changelog for breaking changes, and the Marketplace review ticket for questions.

## Known gaps

Found while writing the docs. None blocks the demo, but each is worth a fix if there's time.

- **The issue panel shows only on items created by this version.** It needs the `understudy.handover` issue property, which the app sets when it creates an item. Handover items created before this version don't have it, so their panel won't appear; create fresh items for the demo. On a new item the panel stays closed until someone opens it once from **View app actions**.
- **In sample mode, nothing turns Practice into "Counts in full".** The bundled history is re-dated to today on every read, so it never counts as new work after a handover. This is deliberate (it used to make old sample work flip items to full credit during judging). Full credit needs new work in live data.

- **Teamwork Graph drops documents untouched for about 30 days.** Live docs coverage from the graph therefore sees recent editors only; a page that hasn't been touched in a month counts as nobody keeping it current, which is arguably the right reading, but it is a platform limit rather than a choice. Confluence pages come through `CONFLUENCE_CONTRIBUTORS`, which worked on the demo site's real pages (275 rows in the Query Builder).

- **Live-mode evidence is shared site-wide.** The cache holds one user's read, so the work titles and links behind a count are shown to everyone who opens Understudy, even where they couldn't open the source. Counts are the same for everyone either way. A fix would show titles only to the account that read them, and roles and counts to others. PRIVACY.md says this.
- **The MCP tools answer from the Confluence install's data.** The app is installed in Jira and in Confluence (the Confluence install is what lets the graph read Confluence pages), and each install keeps its own storage. Only when the app is installed in Confluence as well as Jira (the judges' install link is Jira only), the MCP server runs the tools in the Confluence install, which has its own settings and no record of handovers made in Jira. In sample mode with no handover items open, both give the same answers; once a handover closes, or in live mode, they can differ (on Dec 21 the page said payments-api incidents had 2 people after OPS-3 closed, the MCP tool still said 1). Handover items created through MCP aren't tracked by the Jira page. The Rovo agent runs in Jira and is not affected. Keep the video's MCP beat to suggest-reviewers on ledger, recorded after the demo reset.

Deleting handover items is a fine way to reset the demo: the delete event removes Understudy's record, so the gap can be planned again. The page itself never drops a record on a "not found", because Jira says the same for items the viewer can't see.

## Built on documented but untested assumptions

Each of these will either work or fail with a clear error in Settings or in `npx forge logs`, and none of them blocks the demo, because the bundled sample is always the fallback.

- **The issue-event filter: checked Dec 19.** Jira sends `labels: null` in the event even for labelled items, so the filter lets null through and skips only items whose labels show they aren't handover items. The handler looks each item up and ignores the rest. Removing the label from an item can stop Understudy tracking it.
- **Event and action payloads.** The issue trigger reads `event.issue.id` and `event.eventType`, and the Rovo actions read `payload.service`, `payload.person`, `payload.space` and `payload.draft`. These match the current docs, but I haven't watched them in the logs.
- **The panel's display condition.** `displayConditions` with `entityPropertyEqualTo` on the issue property `understudy.handover` = `'true'`. If the panel never shows, even on new handover items, the condition's value format is the likely cause; step 11 checks it.
- **MCP details.** The server URL, the admin path to turn tools on, and how tool names appear in clients come from Atlassian's `rovo:mcp` docs (a Preview feature). Step 13 checks them.
- **Rovo confirmation for CREATE.** The agent prompt and the skill ask for a yes before `create-handover-items`. Rovo may add its own confirmation for CREATE actions; either way is fine, but check what it looks like before recording.
