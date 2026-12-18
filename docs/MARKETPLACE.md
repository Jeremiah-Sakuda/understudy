# Marketplace listing (Best Marketplace published app bonus)

The bonus rule: the app is published on the Atlassian Marketplace **or submitted for listing**, and the entry gives the listing link or the review ticket link. So Understudy needs a submitted free listing and its review ticket link on the Devpost form. It doesn't need to be approved by the deadline.

Not verified: whether an app with a Marketplace listing (or one in review) can still be installed through the developer console's sharing link. The judges install through that link, so don't change the app's sharing settings, and test the link again after you submit. The bonus needs only the review ticket.

Items marked **verify** are things I couldn't confirm from the docs. Check them in the form or the linked Atlassian page before you submit.

## Steps

1. **Create a Marketplace partner profile.** Sign in at marketplace.atlassian.com with the same Atlassian account that owns the app, open the partner (vendor) management area, and create a partner profile. Accept the Marketplace Partner Agreement. Use your own name or a project name; no company is needed. (**verify** the current menu names.)
2. **Deploy the final version to production.**
   ```powershell
   npx forge deploy --environment production
   ```
   The listing points at the production environment, and so does the install link.
3. **Check "Runs on Atlassian" eligibility.** Understudy declares no `permissions.external` hosts and no remote back end, and stores everything in Forge SQL and Forge KVS, so it should qualify. Check it in the developer console, or with the CLI if your version has the command (**verify**):
   ```powershell
   npx forge eligibility
   ```
   If it reports a problem, note it and send it to me; the listing can be submitted either way.
4. **Make the listing assets** (sizes in the form win; **verify** them there):
   - App logo: a simple square mark, no third-party logos.
   - Three highlight screenshots, from the sample company, matching the three highlights below: the Coverage tab with its headline; Plan an absence for Maya with the handover plan; a handover work item with the Understudy panel.
   - Optional: a listing banner, and the YouTube demo video link.
   - Hide browser bookmarks and extensions in every screenshot. Use only the fictional Fernhill names.
5. **Publish the privacy policy and support pages.** The listing asks for URLs. The simplest is to make this repo (or a small docs repo) public and link to this file's sections, or to paste the text below into a public page.
6. **Create the listing.** From the partner area, choose to publish a new app, pick **Forge** as the app type, and select Understudy and its production environment. (Atlassian has also offered this from the developer console's Distribution page; use whichever your account shows; **verify**.) Fill in:
   - the listing copy below
   - pricing: **Free**
   - hosting: Cloud
   - the privacy policy URL, the support details, and the data security and privacy answers below
   - the end-user terms: Atlassian's standard terms, if the form offers them (**verify**)
7. **Submit for approval.** Submitting opens a review ticket with Atlassian's Marketplace team. Copy the ticket's URL as soon as you get it, from the confirmation screen or the email.
8. **Put the ticket link on the Devpost form** under the Marketplace bonus. If the listing is approved before the deadline, give the listing link instead, or both.
9. **Test the install link again** in a private window after you submit.

Things that could slow review (**verify**):

- Understudy uses features that are still in Preview: the Teamwork Graph API and connector, and `rovo:mcp`. If Marketplace won't approve apps that use Preview features, the review may stall. The bonus still counts a submission, and the review ticket is the evidence.
- Understudy stores Atlassian account IDs and display names (see below). Marketplace has rules for apps that store personal data, including reporting it through Atlassian's personal data reporting API so closed accounts can be erased. Understudy does this weekly (`personal-data-report` scheduled trigger, `privacy.reportPersonalData`). A closed account is removed from the audit log, anonymized as "Former user" on handover records, and dropped from the cached live read. An updated account's cached names are re-read.

## Listing copy

**App name:** Understudy

**Tagline:** Know who steps in before someone steps away.

**Summary:** See, for every service, how many people could step in on code, incidents and docs. Plan an absence before it starts, and turn each gap into assigned Jira work.

### Highlights

1. **See who could step in, service by service.** One map shows every service with three lanes: code, incidents and docs. The riskiest services come first, and every count opens the pull requests, incidents and pages behind it.
2. **Plan an absence before it starts.** Pick who will be away (one person or several, with dates), for leave, a holiday or a rotation change. Understudy shows which lanes fall to one person or nobody and which pages only they have edited, then proposes a handover with a named understudy and mentor for each gap.
3. **Turn gaps into practice that counts.** Create the handover as Jira work items in one click, or from the Rovo agent. A finished item counts as practice, and counts in full once the understudy does real work in that lane. Coverage on the map moves as the work happens.

### Full description

Understudy helps engineering managers prepare for planned absences: parental leave, holidays, on-call changes, reorgs and departures. It counts, for every service, how many people could step in on three kinds of knowledge: changing the code, running the service during an incident, and explaining it in the docs. A service's coverage is its weakest lane.

Counts come from recent work, not from ownership fields. Understudy reads pull requests and reviews, incident work items, and Confluence and document edits through Teamwork Graph and Jira, and weights recent work most.

When someone will be away, plan the absence: the map redraws without them, and Understudy drafts one concrete task per gap, such as shadowing the next incident, pair-reviewing pull requests or co-editing the runbook. Create the tasks as Jira work items, and each item's panel shows the gap it closes. A closed handover counts as practice and fades within weeks unless the understudy does real work in that lane, so coverage follows real exposure, not closed tickets.

Each night, if a lane drops to one person or nobody, Understudy comments on one coverage watch work item that managers can follow.

The same tools work in Rovo, through the Understudy agent and a reusable skill, and in outside agents through the Atlassian MCP server. They can also suggest who should review a pull request, so everyday review grows coverage.

Understudy is service-first: no screen ranks people, absence plans are logged for admins, and an admin can turn absence planning off for the site. It ships with a fictional sample company, so it works the moment it's installed. It runs entirely on Atlassian: no external hosts, and no data leaves Atlassian.

### Categories (pick the closest the form offers)

- Project management
- Reports
- IT and helpdesk (for the incident and on-call angle)

### Keywords

bus factor, key person risk, knowledge sharing, handover, leave planning, parental leave, on-call, incident, runbook, coverage, succession, Teamwork Graph, Rovo, MCP

## Privacy policy (draft)

*Replace the placeholders in angle brackets before publishing.*

**Understudy privacy policy.** Last updated <date>.

Understudy is a Forge app for Jira Cloud, made by <your name>. This policy explains what data Understudy handles and where it's kept.

**Where data is stored.** Understudy runs on Atlassian's Forge platform. Everything it stores is kept in Forge SQL and Forge storage (KVS), inside Atlassian's cloud, for the site where the app is installed. Understudy declares no external hosts, so it can't send data outside Atlassian. The developer has no copy of and no access to your data.

**What it reads.** With your users' permissions, Understudy reads, through Teamwork Graph and the Jira REST API: who authored and reviewed pull requests, who handled incident work items, who created and edited documents and Confluence pages, and the titles, links and dates of that work. It reads Jira users' display names and the list of Jira spaces.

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

**Deletion.** When the app is uninstalled, Forge deletes the app's stored data according to Atlassian's Forge data-retention rules (**verify** the period). To remove data sooner, contact <support email>.

**Contact.** <support email>.

## Data handling statement (short form)

Understudy stores all data in Atlassian's Forge platform (Forge SQL and Forge KVS) for the installing site: settings, handover records, coverage snapshots (counts only), a cache of Teamwork Graph and Jira reads, and a log of absence plans. In Jira it writes handover work items as the user, and, if alerts are on, comments as the app on one coverage watch work item in the alert space. No data leaves Atlassian. The app has no external hosts, no analytics and no third-party processors. Forge deletes the data after uninstall.

## Security and privacy questionnaire (draft answers)

| Question (paraphrased) | Draft answer |
|---|---|
| Does the app store or process end-user data? | Yes: account IDs, display names, and titles, links and dates of work items, pull requests and pages, all inside Forge. |
| Is any data stored or sent outside Atlassian? | No. No `permissions.external` hosts, no remote back end. |
| Where is data stored? | Forge SQL and Forge KVS, managed by Atlassian. |
| Does the app support data residency? | **Verify:** follows Forge's hosted-storage residency support; check whether Forge SQL is covered. |
| Is data encrypted in transit and at rest? | Handled by the Forge platform. **Verify** Atlassian's exact wording for Forge-hosted storage. |
| Third-party sub-processors? | None. |
| Does the app use AI? | The app itself calls no model. It provides actions to Atlassian Rovo and the Atlassian MCP server. |
| Data retention | Settings and handover records until uninstall. Snapshots are pruned to the most recent ones per mode. The absence-plan log keeps the latest 500 entries. Cached reads are replaced on each read. |
| Deletion on uninstall | By the Forge platform (**verify** the period). |
| Personal data reporting API | Implemented: a weekly scheduled trigger reports stored account IDs and erases or refreshes them as Atlassian answers. |
| Admin controls | A Jira admin can turn absence planning and coverage alerts off, and an org or site admin controls whether the MCP tools are exposed. |
| Authentication | Forge handles it. Graph and Jira reads run as the signed-in user; triggers run as the app, including the nightly alert comment. |
| Logging | Forge platform logs only. The app doesn't log personal data on purpose (**verify** by reading `npx forge logs` once). |
| Security contact and vulnerability reports | <security email>. No bug bounty. |
| Certifications | None. |

## Support statement

Understudy is a free app made by an individual developer for Atlassian Codegeist 2026. Support is best effort, by email at <support email>. I aim to reply within three business days. There's no service-level agreement. Bug reports are welcome; please include the site URL, what you did, and what you saw, but no personal data from your site.
