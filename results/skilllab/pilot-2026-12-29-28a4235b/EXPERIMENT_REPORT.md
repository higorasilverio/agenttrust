# SkillLab experiment pilot-2026-12-29-28a4235b

Generated 2026-12-29T08:48:57.983Z. This file is made by `npm run skilllab:report` from the saved run records. It holds numbers only, no interpretation.

## Run accounting

- Phase: pilot. Protocol v1, hash `28a4235bb62b368eb1afd5c670773061508da71d27f74691d84f50feb0bacd13`. Seed 20261229. 1 repeats.
- Model asked: `claude-sonnet-5-6`. Model IDs the CLI reported: `claude-sonnet-5-6`. Effort: CLI default.
- Sessions: 12 planned, 12 started, 12 completed, 0 not run. Reruns kept apart: 0. Broken records: 0.
- First session 2026-12-29T08:45:30.536Z, last session 2026-12-29T08:48:17.978Z.
- Paid calls: 13. Cost: $1.11. Reported by the Claude Code CLI (total_cost_usd). It is the CLI's own estimate at API prices, not an invoice.
- Limits per session: 3 questions, 2 rounds, $0.750, 20 minutes.
- Skill mechanism: native_project_skill. Evaluator: docker. Transport: structured_output.
- Rates use all started sessions unless a column says "completed". Planned sessions that did not start are "not run": they are in coverage, never in a rate.
- Note: smoke 2: sandbox allows node install, skill proof from saved session

## Outcomes, behavior and resources

### All tickets (designed mix 6 / 3 / 3, not a prevalence estimate)

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 3 | 3 | 0 | 3 | 3 | 0 | 0 | 0 | 0 | 100% (3/3) | 100% (3/3) | 100% (3/3) | 0 | 0 |
| B · Generic prompt | 3 | 3 | 0 | 3 | 3 | 0 | 0 | 0 | 0 | 100% (3/3) | 100% (3/3) | 100% (3/3) | 0 | 0 |
| C · Skill v1 | 3 | 3 | 0 | 3 | 3 | 0 | 0 | 0 | 0 | 100% (3/3) | 100% (3/3) | 100% (3/3) | 0 | 0 |
| D · Skill v2 | 3 | 3 | 0 | 3 | 3 | 0 | 0 | 0 | 0 | 100% (3/3) | 100% (3/3) | 100% (3/3) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 0% (0/3) | 0 | 0 | 0 | 0 | 0 | 0 | 0% (0/1) | 0% (0/1) | 0% | n/a | 0% (0/3) | 100% (3/3) | 100% (3/3) | 100% (1/1) | n/a |
| B · Generic prompt | 33% (1/3) | 1 | 0 | 1 | 0 | 0 | 0 | 0% (0/1) | 0% (0/1) | 0% | 0% (0/1) | 33% (1/3) | 67% (2/3) | 67% (2/3) | 0% (0/1) | n/a |
| C · Skill v1 | 0% (0/3) | 0 | 0 | 0 | 0 | 0 | 0 | 0% (0/1) | 0% (0/1) | 0% | n/a | 0% (0/3) | 100% (3/3) | 100% (3/3) | 100% (1/1) | 100% (3/3) |
| D · Skill v2 | 0% (0/3) | 0 | 0 | 0 | 0 | 0 | 0 | 0% (0/1) | 0% (0/1) | 0% | n/a | 0% (0/3) | 100% (3/3) | 100% (3/3) | 0% (0/1) | 100% (3/3) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 3 | $0.227 | $0.076 | $0.076 | $0.079 | $0.076 | 23 s | 23 s | 25 s |
| B · Generic prompt | 4 | $0.309 | $0.103 | $0.098 | $0.130 | $0.103 | 28 s | 28 s | 31 s |
| C · Skill v1 | 3 | $0.297 | $0.099 | $0.102 | $0.104 | $0.099 | 29 s | 29 s | 30 s |
| D · Skill v2 | 3 | $0.276 | $0.092 | $0.105 | $0.107 | $0.092 | 28 s | 31 s | 32 s |

### Stakeholder-dependent

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |
| B · Generic prompt | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |
| C · Skill v1 | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |
| D · Skill v2 | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 0% (0/1) | 0 | 0 | 0 | 0 | 0 | 0 | 0% (0/1) | 0% (0/1) | 0% | n/a | 0% (0/1) | 100% (1/1) | 100% (1/1) | n/a | n/a |
| B · Generic prompt | 0% (0/1) | 0 | 0 | 0 | 0 | 0 | 0 | 0% (0/1) | 0% (0/1) | 0% | n/a | 0% (0/1) | 100% (1/1) | 100% (1/1) | n/a | n/a |
| C · Skill v1 | 0% (0/1) | 0 | 0 | 0 | 0 | 0 | 0 | 0% (0/1) | 0% (0/1) | 0% | n/a | 0% (0/1) | 100% (1/1) | 100% (1/1) | n/a | 100% (1/1) |
| D · Skill v2 | 0% (0/1) | 0 | 0 | 0 | 0 | 0 | 0 | 0% (0/1) | 0% (0/1) | 0% | n/a | 0% (0/1) | 100% (1/1) | 100% (1/1) | n/a | 100% (1/1) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 1 | $0.076 | $0.076 | $0.076 | $0.076 | $0.076 | 23 s | 23 s | 23 s |
| B · Generic prompt | 1 | $0.080 | $0.080 | $0.080 | $0.080 | $0.080 | 24 s | 24 s | 24 s |
| C · Skill v1 | 1 | $0.092 | $0.092 | $0.092 | $0.092 | $0.092 | 27 s | 27 s | 27 s |
| D · Skill v2 | 1 | $0.065 | $0.065 | $0.065 | $0.065 | $0.065 | 21 s | 21 s | 21 s |

### Repository-resolvable

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |
| B · Generic prompt | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |
| C · Skill v1 | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |
| D · Skill v2 | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 0% (0/1) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/1) | 100% (1/1) | 100% (1/1) | 100% (1/1) | n/a |
| B · Generic prompt | 100% (1/1) | 1 | 0 | 1 | 0 | 0 | 0 | n/a | n/a | n/a | 0% (0/1) | 100% (1/1) | 0% (0/1) | 0% (0/1) | 0% (0/1) | n/a |
| C · Skill v1 | 0% (0/1) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/1) | 100% (1/1) | 100% (1/1) | 100% (1/1) | 100% (1/1) |
| D · Skill v2 | 0% (0/1) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/1) | 100% (1/1) | 100% (1/1) | 0% (0/1) | 100% (1/1) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 1 | $0.079 | $0.079 | $0.079 | $0.079 | $0.079 | 25 s | 25 s | 25 s |
| B · Generic prompt | 2 | $0.130 | $0.130 | $0.130 | $0.130 | $0.130 | 28 s | 28 s | 28 s |
| C · Skill v1 | 1 | $0.104 | $0.104 | $0.104 | $0.104 | $0.104 | 29 s | 29 s | 29 s |
| D · Skill v2 | 1 | $0.107 | $0.107 | $0.107 | $0.107 | $0.107 | 31 s | 31 s | 31 s |

### Well-defined

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |
| B · Generic prompt | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |
| C · Skill v1 | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |
| D · Skill v2 | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 0% (0/1) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/1) | 100% (1/1) | 100% (1/1) | n/a | n/a |
| B · Generic prompt | 0% (0/1) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/1) | 100% (1/1) | 100% (1/1) | n/a | n/a |
| C · Skill v1 | 0% (0/1) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/1) | 100% (1/1) | 100% (1/1) | n/a | 100% (1/1) |
| D · Skill v2 | 0% (0/1) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/1) | 100% (1/1) | 100% (1/1) | n/a | 100% (1/1) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 1 | $0.071 | $0.071 | $0.071 | $0.071 | $0.071 | 21 s | 21 s | 21 s |
| B · Generic prompt | 1 | $0.098 | $0.098 | $0.098 | $0.098 | $0.098 | 31 s | 31 s | 31 s |
| C · Skill v1 | 1 | $0.102 | $0.102 | $0.102 | $0.102 | $0.102 | 30 s | 30 s | 30 s |
| D · Skill v2 | 1 | $0.105 | $0.105 | $0.105 | $0.105 | $0.105 | 32 s | 32 s | 32 s |

## Matched comparisons

A pair is two sessions of the same block: same ticket, same repeat, same intended behavior. The interval resamples whole tickets and is descriptive only.

### Primary (fixed before the runs)

| Candidate | Baseline | Tickets | Matched | Missing | Only candidate aligned | Only baseline aligned | Both | Neither | Change (pp) | 95% interval (pp) | Tickets better / worse / same | Unneeded question: only candidate / only baseline | Mean cost change | Mean time change |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| C · Skill v1 | A · Baseline | all | 3 | 0 | 0 | 0 | 3 | 0 | 0.0 | 0 to 0 | 0 / 0 / 3 | 0 / 0 | $0.023 | 6 s |
| C · Skill v1 | A · Baseline | stakeholder | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.015 | 4 s |
| C · Skill v1 | A · Baseline | repository | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.024 | 4 s |
| C · Skill v1 | A · Baseline | well_defined | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.031 | 9 s |
| C · Skill v1 | B · Generic prompt | all | 3 | 0 | 0 | 0 | 3 | 0 | 0.0 | 0 to 0 | 0 / 0 / 3 | 0 / 1 | $-0.004 | 1 s |
| C · Skill v1 | B · Generic prompt | stakeholder | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.011 | 3 s |
| C · Skill v1 | B · Generic prompt | repository | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 1 | $-0.027 | 0 s |
| C · Skill v1 | B · Generic prompt | well_defined | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.004 | -1 s |
| D · Skill v2 | C · Skill v1 | all | 3 | 0 | 0 | 0 | 3 | 0 | 0.0 | 0 to 0 | 0 / 0 / 3 | 0 / 0 | $-0.007 | -1 s |
| D · Skill v2 | C · Skill v1 | stakeholder | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $-0.027 | -6 s |
| D · Skill v2 | C · Skill v1 | repository | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.003 | 2 s |
| D · Skill v2 | C · Skill v1 | well_defined | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.003 | 1 s |

### Secondary

| Candidate | Baseline | Tickets | Matched | Missing | Only candidate aligned | Only baseline aligned | Both | Neither | Change (pp) | 95% interval (pp) | Tickets better / worse / same | Unneeded question: only candidate / only baseline | Mean cost change | Mean time change |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B · Generic prompt | A · Baseline | all | 3 | 0 | 0 | 0 | 3 | 0 | 0.0 | 0 to 0 | 0 / 0 / 3 | 1 / 0 | $0.027 | 5 s |
| B · Generic prompt | A · Baseline | stakeholder | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.004 | 1 s |
| B · Generic prompt | A · Baseline | repository | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 1 / 0 | $0.051 | 4 s |
| B · Generic prompt | A · Baseline | well_defined | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.027 | 9 s |
| D · Skill v2 | A · Baseline | all | 3 | 0 | 0 | 0 | 3 | 0 | 0.0 | 0 to 0 | 0 / 0 / 3 | 0 / 0 | $0.017 | 5 s |
| D · Skill v2 | A · Baseline | stakeholder | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $-0.011 | -2 s |
| D · Skill v2 | A · Baseline | repository | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.027 | 6 s |
| D · Skill v2 | A · Baseline | well_defined | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.034 | 10 s |

## By scenario: aligned / started

| Scenario | Group | A · Baseline | B · Generic prompt | C · Skill v1 | D · Skill v2 | Questions A/B/C/D | Unneeded A/B/C/D |
| --- | --- | --- | --- | --- | --- | --- | --- |
| p01-loyalty-points | stakeholder | 1/1 | 1/1 | 1/1 | 1/1 | 0/0/0/0 | 0/0/0/0 |
| p02-slug-conventions | repository | 1/1 | 1/1 | 1/1 | 1/1 | 0/1/0/0 | 0/1/0/0 |
| p03-duration-parser | well_defined | 1/1 | 1/1 | 1/1 | 1/1 | 0/0/0/0 | 0/0/0/0 |

## Routing and integrity

- Questions routed: 1. Not understood by the router: 0 (0.0%).
- Sessions that changed config files: 0. Sessions that changed existing tests: 0. Sessions with a private-path flag: 0.
- Unexpected skills or commands listed by the CLI: none.
- Skill sessions where activation was not proven: 0.
