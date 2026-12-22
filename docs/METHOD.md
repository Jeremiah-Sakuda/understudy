# Scoring method and calibration

How Understudy decides who "could step in", why it works that way, and how sensitive the answers are to its settings. The code is in `src/engine/`. It has no Forge imports and every rule here has a test in `test/`.

## The model in four lines

For a person *p*, a service *s* and a lane *L* (code, incidents or docs):

1. **Contributions.** Each piece of work counts once per person: a pull request authored or reviewed, an incident assigned, resolved or reviewed afterwards, a page created or edited. It is dated at the person's latest touch, so ten edits to one page count once.
2. **Weight.** *w(p, s, L)* is the sum over those contributions of e^(−age / 90 days). Work from last week counts about 1, work from three months ago about 0.37, and work from a year ago almost nothing.
3. **Understudy.** *p* is an understudy in *(s, L)* when *w ≥ max(1.5, 0.25 × the most active person's weight)*. In plain words: about two pieces of recent work, and at least a quarter of what the lane's expert has.
4. **Coverage.** The number of understudies in a lane. A service's headline coverage is its weakest lane. The map shows all three lanes, so you can always see which lane it is.

## Why these choices

| Choice | Why | What it gives up |
|---|---|---|
| Three lanes, not just code | Most key-person risk sits in incident handling and runbooks. Code-only tools can't see it. | Needs a service-to-artifact map (drafted for you in live mode). |
| Decay instead of a fixed window | No cliff at day 90. Old knowledge fades gradually, as it does for people. | One more parameter (tau). |
| Absolute floor (1.5) | One drive-by review doesn't make someone a backup. | A small, new team may show more zeros at first. |
| Relative share (25% of the leader) | In a busy lane, someone with two touches is not a real backup for someone with forty. | Depends on the leader. See "what-if keeps today's bar" for why this can't be gamed by removing the leader. |
| Headline = weakest lane | A service is only as safe as its thinnest lane. "Great code coverage, nobody can run the pager" is still a risk. | Hides which lane. The map shows all three, and the evidence view shows the work. |
| Counts, not scores | Coverage is about services. The page never ranks people and never shows weights. | Less detail for the curious. Evidence lists the work itself. |

## What-if keeps today's bar

An absence plan asks: "of the people who could step in today, who is left?" The bar for each lane is computed with everyone present and then held fixed.

Recomputing it without the person would be wrong. Removing a lane's expert lowers the 25% bar, so people who were never real backups could suddenly count, and the lane would look *safer* because its expert is gone. Holding the bar fixed means counts can only fall. Each gap is then a lane where the absent person was one of the understudies. There is a test for this case: `what-if keeps today's bar`.

## Handover credit is practice until real work follows

A finished handover work item, such as shadowing an incident or co-editing a runbook, counts as one contribution for the person who did it, but as **practice**:

- Practice fades with a 30-day time constant instead of 90. A ticket closed with nothing behind it drops out of the count within weeks.
- If that person then does real work in the same service and lane after the item was created, such as handling an incident or reviewing a pull request, the credit is **evidenced** and ages normally.
- Practice never makes a lane look safe. The map shows it beside the count ("1 person + 1 in practice"), and colors, the headline, the gadget, the agent's answers and absence gaps are all judged on people with real work. A lane with practice only stays amber. The issue panel on each handover item says Open, Practice or Counts in full.

Practice alone lasts about three weeks: on the sample, Ben's practice on payments-api incidents drops out around day 20. One finished before a six-week leave won't outlast it, so real work, or another round, has to follow.

So closing tickets can't make a lane look safe. What lasts is the real exposure the ticket set up. Tests: `a closed handover is practice: it fades within weeks unless real work follows`.

## Sensitivity

`npm run calibrate` re-scores the Fernhill sample under 48 settings: tau of 60, 90, 120 and 180 days, a floor of 1, 1.25, 1.5 and 2, and a share of 15%, 25% and 35%. For each it counts how many of the 15 lane counts change and whether Maya's absence still shows the same four gaps.

| Result | Settings |
|---|---|
| Whole map unchanged | 32 of 48 |
| Maya's absence shows the same four gaps | 32 of 48 |
| Share (15% to 35%) changes anything, at tau 60 or 90 days and a floor of 1.25 or more | No |
| A floor of 2 with tau 60 or 90 | Changes 2 to 7 cells. Too strict: real backups with a couple of recent incidents drop out. |
| A floor of 1 | Changes 1 to 3 cells. Too loose: one or two old touches start to count. |

Before the fixed-bar change above, Maya's story held in only 15 of the 48 settings. Most of that instability came from the bar dropping when the expert was removed.

What this does and doesn't show: the sample is designed, so this checks that the answers don't hinge on a knife-edge parameter. It does not prove the defaults are right for every team. The test suite also checks margins: on the sample, every understudy clears its bar by at least 20%, and everyone else stays at least 10% below it.

## Backtest on the sample, and what it can't show

`npm run backtest` replays the sample's incidents. For each one, it recomputes coverage from only the work done before the incident opened, skipping each service's first three incidents because there is no history yet. Then it asks who handled the incident.

| Of 30 replayed incidents, the handler was… | |
|---|---|
| Someone with earlier incident work on that service | 29 (97%) |
| Someone a code-only view would list (a code-lane understudy) | 24 (80%) |
| Someone already past the incidents bar | 8 (27%) |
| The one person, when the lane said "one person" | 5 of 16 (31%) |
| Naive baseline: whoever had handled the most so far | 11 (37%) |
| Naive baseline, on the 16 incidents flagged "one person" | 7 of 16 (44%) |

How to read it:

- **Understudy is not a "who answers next" predictor, and the naive baseline beats it at that.** Whoever has handled the most incidents so far is the likeliest next handler (37% against 27%). Understudy asks a different question: how many people have *recent, repeated* exposure, so that one absence doesn't leave nobody. A lane flagged "one person" whose incidents still get picked up by others (11 of 16 here) is the pattern the flag is for. Those responders hadn't cleared the bar, so they were working without recent practice. Whether that hurts (slower resolution, more escalations) is what a real validation would measure. The sample has no resolution times, so this replay can't.
- **The bar is strict for quiet lanes.** The sample has about eight incidents per service in six months. Mid-history, few people have two recent incidents and a quarter of the leader's, so most incidents went to someone with *some* exposure who hadn't yet cleared the bar. That is what Understudy is meant to flag: a lane where people respond without recent, repeated practice. It also means a quiet, well-run service can read "nobody" in incidents. The fix the app proposes is practice: "shadow the next incident".
- **It is not evidence of predictive accuracy.** The sample is a demo world built to show a specific end state, not a team's real history. Validating the model needs a real team's history: replaying a past absence and checking that the flagged lanes were the ones that hurt. That is future work. It needs live data the author doesn't have.

## Practice can't be farmed

A closed handover item adds practice credit, and practice adds at most 1 to a person's weight in a lane (`practiceCap`), however many items they close. That cap is enough for a handover to tip someone already close to the bar, which is the point. It is never enough to make an understudy out of tickets alone: the bar's floor is 1.5. A test closes ten items for one person in one lane and checks they don't become an understudy.

## Names in suggestions

The coverage map holds counts and never ranks people. Two outputs do name people, because they're suggestions for a manager to act on. The handover plan suggests who could take each gap, and reviewer suggestions name one person who knows the code and one learner. Choosing who is "closest to becoming a backup" is a soft ranking within one lane, and we say so. Neither output shows weights or scores. Both are shown only to whoever asks. The reviewer suggestion picks the qualified person with the least recent work across the service, so it doesn't pile reviews on the person the service already leans on.

## Several people away at once

An absence can name several people (a holiday week, a reorg). The rule is the same as for one person: start from today's understudies at today's bar and remove everyone who is away. A lane is a gap when it falls to one person or nobody. "Pages only they have edited" lists pages whose every editor is away. The handover plan never proposes someone who is away. The mentor for a lane is whoever is leaving and held it, if anyone.

## Known limits

- **Exposure, not skill.** The model counts recent hands-on work. It doesn't know seniority, availability, time zones, or who else is away at the same time. The handover plan avoids people who already carry many lanes (a load penalty), but the manager makes the final call.
- **Docs history in Teamwork Graph is short.** On the demo site the graph returned only documents touched in roughly the last 30 days (10 of the sample's 30). In live mode the docs lane therefore sees recent editors only. That mostly matches the model, since a page untouched for a month scores low after decay anyway, but it means the 1.5 floor for docs needs two edits inside about a month rather than inside a quarter. Confluence pages read through `atlassian_user_contributed_to_confluence_page` aren't affected. In sample mode the docs lane uses the bundled copy, and the page says why.
- **Collaborators and Confluence contributors are dated by the page's creation.** They are listed without dates, so only a document's last editor, or a Confluence page's sole contributor, gets the page's update time. A shared Confluence page can therefore look older than it is.
- **Dates in an absence plan** set due dates and wording. The map shows today's coverage without the person, not a forecast across the leave. One fresh edit can't make everyone ever listed on a page look recent, or turn their handover practice into full credit.
- **Reviewer and editor times** are approximated from the artifact's last update when the source has no per-person timestamp (Teamwork Graph relationships). The margin test checks the scorer tolerates this.
- **Incidents in live mode** come from Jira JQL (assignee and resolution) or Teamwork Graph assignees. Who was in the war room, on-call rotations and chat aren't visible yet.
- **Bursts.** Twenty pull requests in one week count as twenty contributions. Decay limits how long a burst matters, but doesn't cap it.
- **The mapping is the hard part in live mode.** "Draft from my data" proposes one service per repository and attaches Confluence spaces and an incident query by name. An admin should review it before saving.

## Tuning

The defaults are in `src/engine/constants.js` (`tauDays`, `floor`, `relativeShare`, `practiceTauDays`). The sweep above is the quickest way to see what a change would do before making it.
