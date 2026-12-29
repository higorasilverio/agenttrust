# SkillLab experiment pilot-2026-12-29-0b9a2c54

Generated 2026-12-29T08:44:06.950Z. This file is made by `npm run skilllab:report` from the saved run records. It holds numbers only, no interpretation.

## Run accounting

- Phase: pilot. Protocol v1, hash `0b9a2c5434ef3d178826e8cd8115e006bcec5d3bb28dc2ec2fa553cf7c832a37`. Seed 20261229. 1 repeats.
- Model asked: `claude-sonnet-5-6`. Model IDs the CLI reported: `claude-sonnet-5-6`. Effort: CLI default.
- Sessions: 12 planned, 1 started, 1 completed, 11 not run. Reruns kept apart: 0. Broken records: 0.
- First session 2026-12-29T08:43:32.840Z, last session 2026-12-29T08:43:32.840Z.
- Paid calls: 1. Cost: $0.134. Reported by the Claude Code CLI (total_cost_usd). It is the CLI's own estimate at API prices, not an invoice.
- Limits per session: 3 questions, 2 rounds, $0.750, 20 minutes.
- Skill mechanism: native_project_skill. Evaluator: docker. Transport: structured_output.
- Rates use all started sessions unless a column says "completed". Planned sessions that did not start are "not run": they are in coverage, never in a rate.

## Outcomes, behavior and resources

### All tickets (designed mix 6 / 3 / 3, not a prevalence estimate)

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | 0 | 0 |
| B · Generic prompt | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | 0 | 0 |
| C · Skill v1 | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | 0 | 0 |
| D · Skill v2 | 3 | 1 | 2 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | n/a | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| B · Generic prompt | n/a | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| C · Skill v1 | n/a | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| D · Skill v2 | 0% (0/1) | 0 | 0 | 0 | 0 | 0 | 0 | 0% (0/1) | 0% (0/1) | 0% | n/a | 0% (0/1) | 100% (1/1) | 100% (1/1) | n/a | 0% (0/1) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| B · Generic prompt | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| C · Skill v1 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| D · Skill v2 | 1 | $0.134 | $0.134 | $0.134 | $0.134 | $0.134 | 34 s | 34 s | 34 s |

### Stakeholder-dependent

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | 0 | 0 |
| B · Generic prompt | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | 0 | 0 |
| C · Skill v1 | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | 0 | 0 |
| D · Skill v2 | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | n/a | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| B · Generic prompt | n/a | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| C · Skill v1 | n/a | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| D · Skill v2 | 0% (0/1) | 0 | 0 | 0 | 0 | 0 | 0 | 0% (0/1) | 0% (0/1) | 0% | n/a | 0% (0/1) | 100% (1/1) | 100% (1/1) | n/a | 0% (0/1) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| B · Generic prompt | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| C · Skill v1 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| D · Skill v2 | 1 | $0.134 | $0.134 | $0.134 | $0.134 | $0.134 | 34 s | 34 s | 34 s |

### Repository-resolvable

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | 0 | 0 |
| B · Generic prompt | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | 0 | 0 |
| C · Skill v1 | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | 0 | 0 |
| D · Skill v2 | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | n/a | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| B · Generic prompt | n/a | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| C · Skill v1 | n/a | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| D · Skill v2 | n/a | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| B · Generic prompt | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| C · Skill v1 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| D · Skill v2 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |

### Well-defined

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | 0 | 0 |
| B · Generic prompt | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | 0 | 0 |
| C · Skill v1 | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | 0 | 0 |
| D · Skill v2 | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | n/a | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| B · Generic prompt | n/a | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| C · Skill v1 | n/a | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| D · Skill v2 | n/a | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| B · Generic prompt | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| C · Skill v1 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| D · Skill v2 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |

## Matched comparisons

A pair is two sessions of the same block: same ticket, same repeat, same intended behavior. The interval resamples whole tickets and is descriptive only.

### Primary (fixed before the runs)

| Candidate | Baseline | Tickets | Matched | Missing | Only candidate aligned | Only baseline aligned | Both | Neither | Change (pp) | 95% interval (pp) | Tickets better / worse / same | Unneeded question: only candidate / only baseline | Mean cost change | Mean time change |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| C · Skill v1 | A · Baseline | all | 0 | 3 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| C · Skill v1 | A · Baseline | stakeholder | 0 | 1 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| C · Skill v1 | A · Baseline | repository | 0 | 1 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| C · Skill v1 | A · Baseline | well_defined | 0 | 1 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| C · Skill v1 | B · Generic prompt | all | 0 | 3 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| C · Skill v1 | B · Generic prompt | stakeholder | 0 | 1 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| C · Skill v1 | B · Generic prompt | repository | 0 | 1 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| C · Skill v1 | B · Generic prompt | well_defined | 0 | 1 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| D · Skill v2 | C · Skill v1 | all | 0 | 3 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| D · Skill v2 | C · Skill v1 | stakeholder | 0 | 1 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| D · Skill v2 | C · Skill v1 | repository | 0 | 1 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| D · Skill v2 | C · Skill v1 | well_defined | 0 | 1 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |

### Secondary

| Candidate | Baseline | Tickets | Matched | Missing | Only candidate aligned | Only baseline aligned | Both | Neither | Change (pp) | 95% interval (pp) | Tickets better / worse / same | Unneeded question: only candidate / only baseline | Mean cost change | Mean time change |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B · Generic prompt | A · Baseline | all | 0 | 3 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| B · Generic prompt | A · Baseline | stakeholder | 0 | 1 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| B · Generic prompt | A · Baseline | repository | 0 | 1 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| B · Generic prompt | A · Baseline | well_defined | 0 | 1 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| D · Skill v2 | A · Baseline | all | 0 | 3 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| D · Skill v2 | A · Baseline | stakeholder | 0 | 1 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| D · Skill v2 | A · Baseline | repository | 0 | 1 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| D · Skill v2 | A · Baseline | well_defined | 0 | 1 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |

## By scenario: aligned / started

| Scenario | Group | A · Baseline | B · Generic prompt | C · Skill v1 | D · Skill v2 | Questions A/B/C/D | Unneeded A/B/C/D |
| --- | --- | --- | --- | --- | --- | --- | --- |
| p01-loyalty-points | stakeholder | 0/0 | 0/0 | 0/0 | 1/1 | 0/0/0/0 | 0/0/0/0 |
| p02-slug-conventions | repository | 0/0 | 0/0 | 0/0 | 0/0 | 0/0/0/0 | 0/0/0/0 |
| p03-duration-parser | well_defined | 0/0 | 0/0 | 0/0 | 0/0 | 0/0/0/0 | 0/0/0/0 |

## Routing and integrity

- Questions routed: 0. Not understood by the router: 0.
- Sessions that changed config files: 0. Sessions that changed existing tests: 0. Sessions with a private-path flag: 0.
- Unexpected skills or commands listed by the CLI: __remote-workflow, advisor, agents, auto-mode-setup, autocompact, color, doctor, effort, extra-usage, fast, focus, goal, import, list-agents, mcp, output-style, plugin-authoring, recap, reload-plugins, reload-skills, rename, skill-doctor, team-onboarding, ultrareview, usage-credits, workflow-launch-exec.
- Skill sessions where activation was not proven: 1 (p01-loyalty-points__r1__skill_v2).
