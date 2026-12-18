# Codegeist 2026 rules (summary)

Official rules: https://codegeist2026.devpost.com/rules (read Dec 17, 2026). This is a summary for planning; the official page wins if anything here differs. Note that `codegeist.devpost.com` is the 2024 edition.

## Dates (Pacific Time)

| What | When |
|---|---|
| Registration and submission | Oct 27, 2026, 9:00 am, to **Dec 22, 2026, 12:00 pm** (3:00 pm ET) |
| Judging | Jan 5, 2027, 1:00 pm, to Feb 3, 2027, 5:00 pm |
| Winners announced | On or around Feb 15, 2027, 9:00 am |

Sponsor: Atlassian. Administrator: Devpost.

## Who can enter

- Individuals at the age of majority where they live, teams of them, and organizations. Teams and organizations name one Representative who submits.
- Excluded: residents of places where US or local law bars entry or prizes (the rules name Brazil, Quebec, Russia, Belarus, Crimea, Cuba, Iran, North Korea, Syria, Sudan, Myanmar, and OFAC-designated countries). Also excluded: people on US denied-party lists, the Sponsor and Administrator and their employees, agents and families, judges and their employers, and anyone with a conflict of interest.

## What to build

- A **Forge app** that integrates with at least one of: Jira, Confluence, Jira Service Management, Bitbucket, Teamwork Graph, Rovo.
- **New or rebuilt.** Either new and unpublished before Oct 27, or an existing app updated or rebuilt on Forge after that date, with a Forge manifest and at least one Forge module.
- **It must work for judges:** it installs in a judge's test environment through an installation link, runs consistently, and works as the video and description show.
- **Third-party SDKs, APIs or data** must be used under their terms.
- No financial or preferential support from Atlassian or Devpost, and the work must be original and solely owned. Hired technical help is allowed if the ideas and ownership stay the entrant's.

## Categories (pick one)

- **Apps for Software Teams:** context for dev teams to ship with confidence, such as code reviews, deployment awareness and triage.
- **Apps for Business Teams:** marketing, sales, HR, finance, support, legal.
- **Apps for Specialized Industries:** healthcare, finance, manufacturing, automotive and others.

## Bonus prizes (6 winners each, $1,500)

| Bonus | To qualify |
|---|---|
| Best Agents (Rovo/Assignable) | Uses `rovo:agent` or `rovo:agentConnector`, or reusable `rovo:skill` and `rovo:action` modules that other agents can call as tools |
| Best app with Atlassian MCP | Exposes tools through the Atlassian MCP server with `rovo:mcp`, optionally with open-source `skill.md` files |
| Best apps with Teamwork Graph integration | Connects data into the graph and/or reads it from the Teamwork Graph API |
| Best Marketplace published app | Published to Marketplace or submitted for listing; give the listing link or the review ticket link |

**One submission can win at most one grand prize and one bonus prize.**

## Grand prizes (per category, so three of each)

| Place | Prize |
|---|---|
| First | $15,000, 2 tickets to Team 2027 (AMER, travel not included), a feature on Atlassian's blog, signed swag |
| Second | $8,000, a chance to be featured on the blog |
| Third | $5,000, a chance to be featured on the blog |

**Participation prize:** an Atlassian developer swag pack for the **first 300 eligible submissions**, first come first served, up to 4 per submission and one per entrant.

## What to submit

- **Demo video.** Under 5 minutes; judges don't have to watch past 5:00. It shows the app working, is public on YouTube, and uses no third-party trademarks, copyrighted music or other material without permission.
- **An installation link** for judges, made by sharing the app from the developer console (Distribution, then Sharing).
- **Setup instructions:** detailed steps for every configuration step and integration.
- **A text description** of the features and functionality.
- **How the project meets the main technology requirement.**
- **The category and any bonus prizes**, each with its write-up.
- **English**, or English translations of everything.

From the official submission checklist (Updates, Dec 15), the form also asks for:

- the **App ID** from the developer console
- a short explanation of the category choice
- the project start date
- the Forge feedback and **AI tools** questions
- survey questions and eligibility checkboxes
- invitations accepted by any teammates

Submissions lock at the deadline. Until then you can keep editing.

## Judging

1. **Stage one (pass/fail):** the project reasonably fits the theme and applies the featured APIs.
2. **Stage two:** five equally weighted criteria. In tie-break order:
   1. **Technological Implementation:** a genuine, working, non-trivial app, not a shallow wrapper or one hardcoded demo path.
   2. **Design:** a complete, coherent product, not a proof of concept.
   3. **Potential Impact:** a credible, specific case for a real problem and a real audience, which the demo shows it solves.
   4. **Innovation/Idea:** creative, and different from existing concepts.
   5. **Presentation:** the video shows the app working end to end and says what problem it solves, for whom, and why it matters.

Ties go to the higher score on the first criterion, then the next, then a judges' vote.

## Other rules worth knowing

- Multiple submissions are allowed if each is substantially different.
- Entrants keep their IP. Atlassian gets a license to use the submission for judging, and Atlassian and Devpost may publicize it and the entrants for three years.
- After the deadline, only changes the Sponsor allows (for infringing, personal or inappropriate material) are possible.
- Atlassian asks entrants to develop on the free, Rovo-enabled Codegeist site, made with `forge site provision` (Updates, Dec 11).

## How Understudy lines up

| Rule | Status |
|---|---|
| Forge app integrating Jira, Teamwork Graph and Rovo | Done |
| New during the submission period | First commit Dec 17, 2026 |
| Installs by link and works for judges | Built. The install link, the setup guide run and the timings are on your list. The page works on bundled sample data straight after install, with no setup. |
| Category: Apps for Software Teams | Fits "context to ship with confidence". Write the short explanation on the form. |
| Bonus: Teamwork Graph | Qualifies: the connector pushes data into the graph and the app reads it back. docs/BONUS-TEAMWORK-GRAPH.md |
| Bonus: Agents | Qualifies, and stronger than before: `rovo:agent` with five actions, including a CREATE action that runs only after the user confirms, plus a reusable `rovo:skill` that other agents can use. The official name is "Best Agents (Rovo/Assignable)". docs/BONUS-AGENTS.md |
| Bonus: MCP | **Now entered.** `rovo:mcp` exposes the five actions as tools on the Atlassian MCP server, and `skills/service-coverage/SKILL.md` is the open skill file. The repo is private and has no license yet, so publishing the skill openly is a by-hand step. docs/BONUS-MCP.md |
| Bonus: Marketplace | **Now planned** through a listing submission, which the rule accepts ("submitted for listing", with the review ticket link). A manual step: docs/MARKETPLACE.md. Not verified: whether a listed app can still be shared by install link, so test the link after submitting. |
| One bonus at most | A submission can win at most one bonus prize. Entering four raises the odds of winning one; it can't win more. |
| Video rules | The script runs about 3:47 (hard max 4:15, well under the 5-minute limit), no music, fictional names, no outside logos |
| Technology explanation and bonus write-ups | docs/TECHNOLOGY.md, docs/BONUS-TEAMWORK-GRAPH.md, docs/BONUS-AGENTS.md, docs/BONUS-MCP.md, docs/MARKETPLACE.md |
| App ID, AI tools question, start date, survey | **New to the plan:** on the form, not in the PRD |
| Participation prize | **At risk:** 11,371 people had registered by Dec 17, and only the first 300 eligible submissions get swag. Submit as soon as the install link works rather than waiting for Dec 21; edits are allowed until the deadline. |

## Platform deadline: `app.rovo` metadata from Jan 5, 2027

From Jan 5, 2027, Atlassian requires `app.rovo` metadata in the manifest of any app that defines `rovo:mcp` or `rovo:skill`, and blocks deploys of apps that don't have it. Understudy defines both. The current `@forge/manifest` schema doesn't include `app.rovo` yet, so:

- update the Forge CLI before the final deploy, and add `app.rovo` if `forge lint` or `forge deploy` asks for it
- deploy the final production version **before Jan 5, 2027**, which is also the day judging starts

Judging runs from Jan 5 to Feb 3, 2027, so any fix deployed during judging must already include `app.rovo`. That's another reason to freeze production after submitting.

Source: https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-mcp/
