# Understudy

**Know who steps in before someone steps away.**

## Inspiration

In three weeks, Maya starts parental leave.

She's a senior engineer on a payments team, and Priya, her manager, wants two things: for Maya to switch off completely, and for the team to be fine without her. So Priya checks the service she worries about most, payments-api. Four people know the code. It looks safe.

It isn't. Maya handled 10 of the last 14 payments-api incidents. Four people can change that service. Only one has the recent practice to rescue it.

The team would normally find that out at 2 a.m., in week two of Maya's leave, from an outage. Then someone has a bad choice to make: struggle on alone, or call Maya.

Maya, Priya and their company, Fernhill Payments, are fictional. The gap isn't. In a 2018 Panopto survey of more than 1,000 US workers, 42% of the knowledge people used at work was known only to them. A 2016 study of 133 popular GitHub applications found that about a third depended on a single developer.

Theatres solved this long ago. Nobody waits for opening night to ask who else knows the part. They name an understudy, and the understudy rehearses.

## What it does

Understudy brings that habit to software teams, inside Jira.

1. **See who could step in.** For every service, it counts the people with recent work in three lanes: code, incidents and docs. That's how it catches what a code-only view misses.
2. **Plan the absence.** Priya picks Maya and her dates, and the map redraws without her. Four lanes fall to one person or nobody, and three key pages turn out to have no other editor.
3. **Cast the understudies.** Each gap becomes a concrete task: Ben shadows the next payments incident, Diego pair-reviews the next ledger pull requests. One click creates the Jira work items, due a week before Maya leaves.
4. **Make sure they rehearse.** When Ben closes the ticket, the map says "1 person + 1 in practice". The lane stays amber, and the practice fades within weeks unless Ben does real incident work.
5. **Hear about it early.** If a lane drops to one person or nobody, a nightly check comments on a Jira item that managers can watch.

It also answers where the question comes up. In Rovo, the Understudy agent drafts a handover and creates it only after a yes. Through the Atlassian MCP server, a coding agent can ask who should review a pull request and get two names: someone who knows the code, and a good next person to become a backup. Every review becomes a small rehearsal.

## How it's different

Code-ownership tools read version-control history. Service catalogs record who owns a service. Understudy asks who has recently done the work, in incidents and docs as well as code. Then it turns each gap into Jira work and checks whether real work followed.

## The idea at the center

**A closed ticket isn't knowledge.** It would have been easy to turn the map green whenever a handover task was marked Done. That would also have made the map useless, because the team would feel safe without being safe. So in Understudy practice is always shown separately, and only real work makes a lane safe.

The second rule came just as early: **count coverage, never rank people.** A tool that shows who knows what could easily become a tool for judging people. Understudy's map shows counts per service. Opening a count does show who did the work, so there are guardrails: no scores or performance ratings, a log of absence plans for admins, and a switch that turns off absence planning and hides the names behind each count.

## How it's built

Understudy is one Forge app that runs entirely on Atlassian, with no outside servers.

- **Teamwork Graph** is what makes the three-lane view possible. It links people to pull requests, documents and incidents in one place. A connector can also load the Fernhill sample into the graph.
- **Rovo** hosts the Understudy agent and its five actions: check coverage, simulate an absence, suggest reviewers, draft a handover, and create the work items. It skips gaps already in progress, and creates nothing without a draft that still matches the plan. A reusable skill gives other agents the same workflow.
- **Atlassian MCP** gives coding agents the same five tools, signed in as the user.
- **Jira** is home: a page, a dashboard gadget and a panel on every handover item, built with UI Kit, with Forge SQL behind them.

It works the moment it's installed: Fernhill ships inside the app, so an empty site has a full map to explore. **It isn't only a demo.** An admin can switch to the site's own data. Understudy then drafts a service map from its repositories, Confluence pages and incident spaces, and runs the same scoring on it.

## Challenges

- **Deciding what counts.** One drive-by review doesn't make someone a backup, and work from a year ago shouldn't count like last week's. I settled on recent, repeated work, measured against the people who do the most in that lane. Removing an expert can then only lower the count, never flatter it.
- **Reading months of work.** Teamwork Graph is strongest on recent activity, while knowledge builds up over months. Understudy weighs work by how recent it is, and the map says which source each lane came from.
- **Catching every update.** Jira often sends a work item's labels as empty, even when it has them. Testing on a live site showed me that, so Understudy checks the item itself instead of trusting the event.
- **Letting an agent act safely.** Between a draft and a yes, someone's work can change. Each draft carries a code, and if the plan no longer matches it, nothing is created.

## What I learned

"Who knows this?" is the wrong question, because it always has an answer. "Who *else* knows this?" is the one that finds the risk.

## What's next

- Pilots with real teams, starting with a planned leave.
- Forecasting across the whole absence, so the plan also says when a second rehearsal is due.
- One shared history across Jira and Confluence.
- A Marketplace listing.

## Try it

Install it, open **Apps > Understudy**, and select **Plan Maya's leave**. You'll see what Priya sees in about two minutes.
