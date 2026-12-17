# Teamwork Graph bonus

Teamwork Graph is Understudy's main read path. It's also how the app's sample company arrives.

## Reads: who did the work, across tools

Coverage needs people linked to work in three places at once. Teamwork Graph is the one API that connects a person to pull requests in an external code host, documents and Confluence pages, and work items, so Understudy reads all three lanes through it:

- **Code.** `external_user_created_external_pull_request` and `atlassian_user_created_pull_requests` give authors; `atlassian_user_reviewed_pull_requests` gives reviewers.
- **Docs.** `atlassian_user_created_documents`, `atlassian_user_updated_documents` and `atlassian_user_contributed_to_confluence_page`.
- **Incidents.** `atlassian_user_assigned_work_items` for the sample's incident work items. On a live site, JSM incidents are read with JQL.

Each relationship is a saved Cypher query, run by key with `customQuery` as the signed-in user, 25 rows a page. Results map to services by repository, Confluence space or service path. Docs/TECHNOLOGY.md lists every query and scope.

We used the granular `read:graph:<object>:<product>` scopes, one per object type we read, and nothing broader.

## Writes: a connector that brings its own company

A judge's fresh site has one user, so every service would show a single understudy. Understudy's `graph:connector` fixes that: when an admin connects "Fernhill sample", the connector pushes a fictional company into Teamwork Graph. That's 12 people through `setUsers`, plus 410 objects through `setObjects` in batches of up to 100:

- 5 software services and 5 repositories
- 320 pull requests, each sent with its repository container and with authors and reviewers
- 45 incidents as work items, with assignee and collaborators
- 30 documents, with creator, last editor, owners and collaborators

The data ships inside the app, and connection validation calls nothing external. Every install gets the same company, with four planted stories the demo uses.

## Built for how the graph works

- **Reads run as the user.** The page and Rovo actions read the graph and cache the normalized result in Forge SQL. The nightly and Jira-event triggers recompute from that cache.
- **Saved queries.** New apps can't send raw Cypher, so the queries are saved once against the app and the keys are kept in Forge environment variables.
- **Runs on Atlassian.** The app declares no external hosts, which matches Atlassian's advice for graph apps.
- **Graceful fallback.** If a query is missing or returns too little, that lane falls back to the bundled copy of the sample, and the app says so. The demo never depends on a server we run.
