# Understudy privacy policy

Last updated December 19, 2026.

Understudy is a Forge app for Jira Cloud, made by Jeremiah Sakuda. This policy explains what data Understudy handles and where it's kept.

**Where data is stored.** Understudy runs on Atlassian's Forge platform. Everything it stores is kept in Forge SQL and Forge storage (KVS), inside Atlassian's cloud, for the site where the app is installed. Understudy declares no external hosts, so it can't send data outside Atlassian. The developer has no copy of and no access to your data.

**What it reads.** With your users' permissions, Understudy reads, through Teamwork Graph and the Jira REST API: who authored and reviewed pull requests, who handled incident work items, who created and edited documents and Confluence pages, and the titles, links and dates of that work. It reads Jira users' display names and the list of Jira spaces. In live mode, the last full read is cached for the whole site, so the titles and links behind a count are the ones the reading user could see; another user who opens that count sees those same titles, even for a repository or space they can't open themselves. Sample mode shows only fictional data.

**What it stores.**

- Settings: the data mode, the default Jira space, the alert space, the service map, the absence-planning switch, the alert switch and the key of the coverage watch work item.
- Handover records: the Jira work item ID and key, the service and lane, the understudy's account ID and name, and when the item was created and closed.
- Coverage snapshots: counts per service and lane, with no names.
- A cache of what it read: people's account IDs and names, and the titles, links and dates of their work, so the page loads fast and scheduled recomputes can run.
- A log of absence plans: when a plan was run, the account ID of who ran it, the names of the people it was for, and the optional reason and dates. It keeps the latest 500 entries; admins see the last 20.
- The sample connector's status. The sample company is fictional.

**What it writes.** Handover work items, created as the user who asks, with an issue property that marks them as handover items. If alerts are on, the app itself comments on one "Understudy coverage watch" work item in the alert space (chosen by a Jira admin) when coverage drops. Those comments name services and lanes, not people.

**What it doesn't do.** No analytics, tracking, cookies or advertising. No data is sold or shared with third parties. Understudy calls no AI model itself; the Understudy Rovo agent and MCP tools run inside Atlassian Rovo and the Atlassian MCP server under Atlassian's terms.

**Who can see it.** People on your site who can open the app. Absence planning names only the people it was run for, and only Jira admins see the log. Alert comments are visible to anyone who can see the coverage watch work item, and they name services and lanes, not people. A Jira admin can turn absence planning off, which also hides names in the evidence lists.

**Closed accounts.** Understudy checks the accounts it stores with Atlassian's personal data reporting API every week. A closed account is removed from the absence-plan log, shown as "Former user" on handover records, and dropped from the cached read. An updated account's cached name is read again.

**Deletion.** When the app is uninstalled, Forge deletes the app's stored data under Atlassian's Forge data-retention rules. To ask for data to be removed sooner, contact the address below.

**Contact.** Sasinesakuda@gmail.com
