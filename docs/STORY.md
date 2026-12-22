# Understudy

**Know who steps in before someone steps away.**

## Inspiration

In three weeks, Maya starts parental leave.

She's a senior engineer on a payments team, and Priya, her manager, wants two things: for Maya to switch off completely, and for the team to be fine without her. So Priya checks the riskiest service, payments-api. Four people know the code. It looks safe.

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
5. **Hear about it early.** If a lane drops to one person or nobody, a nightly check comments on a Jira item that managers can watch. (On a team's own data, it checks only what was read in the last day and a half, and says what it skipped.)

It also answers where the question comes up. In Rovo, the Understudy agent drafts a handover and creates it only after a yes. Through the Atlassian MCP server, a coding agent can ask who should review a pull request and get two names: someone who knows the code, and a good next person to become a backup. Every review becomes a small rehearsal.

## The idea at the center

**A closed ticket isn't knowledge.** It would have been easy to turn the map green whenever a handover task was marked Done. That would also have made the map useless, because the team would feel safe without being safe. So in Understudy practice is always shown separately, and only real work makes a lane safe.

The second rule came just as early: **count coverage, never rank people.** A tool that shows who knows what could easily become a tool for judging people. Understudy's map shows counts per service. Opening a count does show who did the work, so there are guardrails: no scores or performance ratings, a log of every absence plan for admins, and a switch that turns off both the planning and the names.

## How it's built

Understudy is one Forge app that runs entirely on Atlassian, with no outside servers.

- **Teamwork Graph** is what makes the three-lane view possible. It links people to pull requests, documents and incidents in one place. A connector can also load the Fernhill sample into the graph.
- **Rovo** hosts the agent, its five actions and a reusable skill. Creating work takes a draft first, and if the plan changes in between, nothing is created.
- **Atlassian MCP** gives coding agents the same five tools, signed in as the user.
- **Jira** is home: a page, a dashboard gadget and a panel on every handover item, built with UI Kit, with Forge SQL behind them.

It works the moment it's installed. Fernhill ships inside the app, so an empty site shows a real map right away.

## Challenges

- **My own demo broke my own rule.** In an early version, closing Ben's ticket turned payments-api green and took it off the risk list: the exact thing I said a tool shouldn't do. I rebuilt the counting so practice can never make a lane look safe, on the map, in the headline or in the agent's answers.
- **The graph forgets.** In testing, Teamwork Graph kept only documents edited in about the last 30 days, while knowledge fades over months. The app says which source each lane came from instead of hiding the gap.
- **Silent events.** Jira often sends a work item's labels as empty even when it has them, so my first filter quietly dropped every update. I found it only by testing on a live site.
- **Two installs, two memories.** Installed in both Jira and Confluence, the app keeps separate storage for each, so the MCP tools don't see handovers created in Jira. That limit is documented, and it's next on the list.

## What I learned

"Who knows this?" is the wrong question, because it always has an answer. "Who *else* knows this?" is the one that finds the risk.

## What's next

- Forecasting across the leave. Practice lasts about three weeks and Maya's leave is six, so the plan should say when a second round is due.
- Trying it with real teams. So far it has been shown on a fictional company, and the test that matters is a real leave that stays quiet.
- One shared memory across Jira and Confluence.
- A Marketplace listing.

## Try it

Install it, open **Apps > Understudy**, and select **Plan Maya's leave**. You'll see what Priya sees in about two minutes.
