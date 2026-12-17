# Demo video script (4:15, hard max 4:40)

The story: Maya Lindqvist, a senior engineer at Fernhill Payments, starts six weeks of parental leave on Jan 4. Priya, her engineering manager, wants the leave to be quiet for Maya and for on-call. This is about resilience, not about tracking who might leave.

| Time | On screen | Voiceover |
|---|---|---|
| 0:00 to 0:20 | Jira, Apps, Understudy. The Coverage tab is already open. The headline reads "3 services are one person or less from trouble. 1 lane has nobody who could step in. 3 lanes rest on one person." | Understudy is a Jira app for engineering managers. It shows, for every service, who could step in when someone is away. Priya runs payments at Fernhill. Maya, her senior engineer, starts six weeks of parental leave on January 4. |
| 0:20 to 0:28 | One plain-text card, no logos: "4 in 10 pieces of job knowledge are known only to the person doing the job (Panopto survey, 1,000+ US workers). Nearly half of 133 popular open-source applications depend on one developer (Avelino et al., 2016)." | Knowledge piling up on one person is normal. Most teams find out during an outage. |
| 0:28 to 1:05 | Back on the map. The rows run riskiest first: fraud-rules (docs: nobody), ledger, payments-api. Hover the legend. On payments-api, select the incidents count, "1 person · Evidence". The evidence list shows Maya on 9 of the last 11 incidents, each key linking to Jira. Close it. | The riskiest services come first. Each service has three lanes: who could change the code, run it during an incident, and explain it in the docs. Every count opens the work behind it. Payments-api incidents rest on Maya alone. |
| 1:05 to 1:35 | Select **Plan Maya's leave** in the "Try it in 30 seconds" box. The **Plan an absence** tab opens with Maya Lindqvist and Parental leave filled in. Four lanes fall: ledger code and ledger docs to nobody, payments-api incidents to nobody, payments-api docs to one person. Below: "Pages only Maya has edited": Ledger runbook, Payments API runbook, Reconciliation guide. | Priya plans the absence. The map redraws without Maya. Four lanes fall, and three runbooks have no other editor. That's a codebase, an incident rotation and the docs, all held by one person. |
| 1:35 to 2:05 | Select **Plan the handover**. Four tasks with understudies: Diego pair-reviews ledger pull requests, Fatima co-edits the Ledger runbook, Ben shadows the next payments-api incident, Tomás co-edits the Payments API runbook, each with Maya as mentor. Choose the OPS space, select **Create 4 work items**. The new keys appear as links. | Each gap becomes a concrete task with a named understudy and Maya as mentor. One click creates them in Jira, three weeks before she leaves. |
| 2:05 to 2:30 | Open Ben's item, "Shadow the next payments-api incident (Ben Adeyemi)". The **Understudy handover** panel shows "Closes a gap in payments-api incidents" and an **Open** lozenge. Move the item to Done and reload: the lozenge reads **Practice**. | The panel says which gap the item closes. When it's done, it counts as practice. Practice fades within weeks unless Ben does real incident work, so a closed ticket alone can't fake coverage. |
| 2:30 to 2:45 | The pre-staged second item (see production notes): its panel reads **Counts in full**, "Done, and Ben has done real work in payments-api incidents since." If you couldn't stage one, stay on the handover list at the bottom of the plan and point at "Done, practice". | Once he handles a real incident, the handover counts in full and ages like any other work. |
| 2:45 to 3:25 | Rovo Chat, the Understudy agent. Ask "Which services are one person away from trouble?" The agent drafts tasks for the current gaps: a new one for fraud-rules docs, and the two ledger gaps marked as already in progress. Type "Create the new one in the OPS space." The agent shows what it will create and asks for a yes. Type "Yes." It lists the created key: "Co-edit the Fraud rules runbook (Kira Novak)". | The same engine works in Rovo. The agent drafts first, skips gaps already in progress, and creates nothing until Priya says yes. |
| 3:25 to 3:47 | A terminal running Claude Code, connected to Understudy through the Atlassian MCP server. Ask "How safe is payments-api right now?" It calls get-service-coverage and answers: incidents, 2 people could step in, one of them only through handover practice so far. | Outside agents get the same tools through the Atlassian MCP server, with the same rules: the user's permissions, and a yes before anything is created. |
| 3:47 to 4:15 | Back on Coverage, select **Read latest data**. The green banner reads "Changes since ...: payments-api incidents: 1 person to 2 people", and the cell shows "1 in practice". End on the tagline, with one line of small text: "Counts per service, never a ranking of people. Admins can turn absence planning off." | Coverage moves as the work happens, not on a slide. Understudy turns "who else knows this?" into assigned work before the leave starts, not during the outage. Know who steps in before someone steps away. |

The timings add up to 4:15: 20 + 8 + 37 + 30 + 30 + 25 + 15 + 40 + 22 + 28 seconds. The voiceover runs at about 150 words a minute, so each line fits its row.

## Production notes

- **Site.** Record on the Rovo-enabled Codegeist site, in sample mode. The bundled sample is enough; connecting the Fernhill connector first is better, because the source line then says "Teamwork Graph".
- **Start clean.** Before the take, the Handover plan for Maya must show four fresh tasks and no "In progress" rows. Deleting old items in Jira may not clear them from Understudy (see docs/TODO-BY-HAND.md, "Known gaps"), so check the plan, not Jira.
- **The "Counts in full" item.** Sample data can't produce it quickly (see docs/TODO-BY-HAND.md, step 14). If you don't have a staged item, use the fallback in the 2:30 row and keep the line.
- **Rovo.** Rovo may show its own confirmation before the CREATE action runs; that's fine, keep it in. Cut the waiting time while the agent thinks. If the agent answers the first question without drafting, ask "Draft a handover for the current gaps."
- **MCP.** An org admin must turn on Understudy's tools for the site first (docs/INSTALL.md, step 5). Start Claude Code, run `/clear` so the welcome banner is out of frame, then ask the question. Install the skill from `skills/service-coverage` so the client picks the right tool.
- **The panel.** Issue panels load once, so reload the work item after moving it to Done.
- **Old banners.** A "Changes since" banner left from earlier runs can sit above the headline at 0:00. Record the opening on a site with no earlier handover activity, or reshoot that row last.
- **Ben's item first.** Close only Ben's item before the closing beat. Closing more items changes more cells and makes the banner longer.

## Checks before you upload

- Under 4:40, and never past 5:00
- Public on YouTube
- No music, no outside logos, only fictional names. Product names appear only where they explain an integration (Jira, Rovo, Teamwork Graph, Claude Code, MCP).
- Hide browser bookmarks, extensions and the terminal's welcome banner
- The video matches what the app does, step by step
