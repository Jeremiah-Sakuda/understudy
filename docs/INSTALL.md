# Install Understudy

About 5 minutes. You need to be an organization admin on the Jira site, because apps that read Teamwork Graph need an org admin to install them. Whoever created a test site is normally its org admin.

## 1. Install the app

1. Open the install link: `<install link>`.
2. Pick your Jira site and select **Get app** (or **Install**), then approve the permissions.

<!-- screenshot: docs/img/01-install.png -->

## 2. Connect the sample company

Understudy ships with Fernhill Payments, a fictional team of 12 engineers with 5 services and six months of history. It loads into Teamwork Graph through the app's own connector. Nothing is fetched from outside Atlassian.

1. Go to **Atlassian Administration** (admin.atlassian.com).
2. Select **Apps**, then your site, then **Connected apps**.
3. Find **Understudy** and select **View app details**.
4. Open the **Connections** tab.
5. Under **Teamwork Graph connectors**, select **Connect** next to **Fernhill sample**.
6. Name the connection **Fernhill sample** and select **Connect**.

<!-- screenshot: docs/img/02-connections.png -->

Loading takes under a minute. <!-- measured time: fill in after the install test -->

## 3. Open Understudy

1. In Jira, open **Apps** in the top bar, then **Understudy**.
2. The **Coverage** tab shows five services across three lanes: code, incidents and docs. A red cell means nobody could step in, a yellow one means one person.
3. Select a cell to see the pull requests, incidents and pages behind its count.

The map works straight after install, even before step 2 finishes, because a copy of the sample also ships inside the app. **Settings**, **Sources** shows where each lane's data came from.

<!-- screenshot: docs/img/03-map.png -->

## 4. Try the core loop

1. **What if**: choose **Maya Lindqvist**. Four lanes fall to one person or nobody, and the Payments API runbook has no other editor.
2. Select **Plan the handover**. Each gap gets a task and a suggested understudy.
3. Choose a Jira space and select **Create 4 work items**. Fernhill's people are fictional, so the items are created unassigned, with the understudy's name in the title.
4. Move the **Shadow the next payments-api incident** item to Done. Back on **Coverage**, select **Refresh**: payments-api incidents moves from 1 person to 2 people, and the change is listed at the top.

## 5. Optional: ask Rovo

On a site with Rovo, open **Rovo Chat**, choose the **Understudy** agent, and ask "Who could cover ledger next week?" or "Draft a handover for Maya". The core loop never needs Rovo.

## 6. Optional: your own data

In **Settings**, a Jira admin can switch to **This site's own data** and map each service to its repositories, an incident JQL, and its Confluence spaces. Code and docs come from Teamwork Graph, and incidents from Jira.

## Privacy

The map shows counts, never a ranking of people. What-if names one person at a time, saves nothing and notifies no one. A Jira admin can turn what-if off for the whole site in **Settings**.
