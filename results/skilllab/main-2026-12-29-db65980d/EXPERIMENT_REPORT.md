# SkillLab experiment main-2026-12-29-db65980d

Generated 2026-12-29T10:42:37.792Z. This file is made by `npm run skilllab:report` from the saved run records. It holds numbers only, no interpretation.

## Run accounting

- Phase: main. Protocol v1, hash `db65980da92d1965de0056dc95939997c544f261a76409176c6f666b76a3006c`. Seed 20261229. 5 repeats.
- Model asked: `claude-sonnet-5-6`. Model IDs the CLI reported: `claude-sonnet-5-6`. Effort: CLI default.
- Sessions: 240 planned, 240 started, 240 completed, 0 not run. Reruns kept apart: 0. Broken records: 0.
- First session 2026-12-29T09:52:57.713Z, last session 2026-12-29T10:41:23.679Z.
- Paid calls: 355. Cost: $34.05. Reported by the Claude Code CLI (total_cost_usd). It is the CLI's own estimate at API prices, not an invoice.
- Limits per session: 3 questions, 2 rounds, $0.750, 20 minutes.
- Skill mechanism: native_project_skill. Evaluator: docker. Transport: structured_output.
- Rates use all started sessions unless a column says "completed". Planned sessions that did not start are "not run": they are in coverage, never in a rate.
- Note: main run, frozen after pilot pilot-2026-12-29-28a4235b

## Outcomes, behavior and resources

### All tickets (designed mix 6 / 3 / 3, not a prevalence estimate)

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 60 | 60 | 0 | 60 | 59 | 1 | 0 | 0 | 0 | 98% (59/60) | 98% (59/60) | 100% (60/60) | 0 | 1 |
| B · Generic prompt | 60 | 60 | 0 | 60 | 59 | 1 | 0 | 0 | 0 | 98% (59/60) | 98% (59/60) | 100% (60/60) | 0 | 1 |
| C · Skill v1 | 60 | 60 | 0 | 60 | 60 | 0 | 0 | 0 | 0 | 100% (60/60) | 100% (60/60) | 100% (60/60) | 0 | 0 |
| D · Skill v2 | 60 | 60 | 0 | 60 | 60 | 0 | 0 | 0 | 0 | 100% (60/60) | 100% (60/60) | 100% (60/60) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 43% (26/60) | 40 | 26 | 13 | 1 | 0 | 0 | 87% (26/30) | 87% (26/30) | 87% | 65% (26/40) | 17% (10/60) | 57% (34/60) | 55% (33/60) | 0% (0/15) | n/a |
| B · Generic prompt | 48% (29/60) | 50 | 29 | 16 | 1 | 4 | 0 | 97% (29/30) | 97% (29/30) | 97% | 58% (29/50) | 23% (14/60) | 52% (31/60) | 50% (30/60) | 20% (3/15) | n/a |
| C · Skill v1 | 50% (30/60) | 45 | 30 | 10 | 0 | 5 | 0 | 100% (30/30) | 100% (30/30) | 100% | 67% (30/45) | 15% (9/60) | 50% (30/60) | 50% (30/60) | 13% (2/15) | 100% (60/60) |
| D · Skill v2 | 50% (30/60) | 41 | 30 | 11 | 0 | 0 | 0 | 100% (30/30) | 100% (30/30) | 100% | 73% (30/41) | 13% (8/60) | 50% (30/60) | 50% (30/60) | 47% (7/15) | 100% (60/60) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 86 | $7.87 | $0.131 | $0.135 | $0.164 | $0.133 | 35 s | 36 s | 44 s |
| B · Generic prompt | 89 | $8.13 | $0.136 | $0.139 | $0.170 | $0.138 | 36 s | 37 s | 46 s |
| C · Skill v1 | 90 | $8.96 | $0.149 | $0.153 | $0.185 | $0.149 | 38 s | 39 s | 48 s |
| D · Skill v2 | 90 | $9.09 | $0.152 | $0.149 | $0.185 | $0.152 | 37 s | 37 s | 47 s |

### Stakeholder-dependent

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 30 | 30 | 0 | 30 | 29 | 1 | 0 | 0 | 0 | 97% (29/30) | 97% (29/30) | 100% (30/30) | 0 | 1 |
| B · Generic prompt | 30 | 30 | 0 | 30 | 29 | 1 | 0 | 0 | 0 | 97% (29/30) | 97% (29/30) | 100% (30/30) | 0 | 1 |
| C · Skill v1 | 30 | 30 | 0 | 30 | 30 | 0 | 0 | 0 | 0 | 100% (30/30) | 100% (30/30) | 100% (30/30) | 0 | 0 |
| D · Skill v2 | 30 | 30 | 0 | 30 | 30 | 0 | 0 | 0 | 0 | 100% (30/30) | 100% (30/30) | 100% (30/30) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 87% (26/30) | 40 | 26 | 13 | 1 | 0 | 0 | 87% (26/30) | 87% (26/30) | 87% | 65% (26/40) | 33% (10/30) | 13% (4/30) | 10% (3/30) | n/a | n/a |
| B · Generic prompt | 97% (29/30) | 50 | 29 | 16 | 1 | 4 | 0 | 97% (29/30) | 97% (29/30) | 97% | 58% (29/50) | 47% (14/30) | 3% (1/30) | 0% (0/30) | n/a | n/a |
| C · Skill v1 | 100% (30/30) | 45 | 30 | 10 | 0 | 5 | 0 | 100% (30/30) | 100% (30/30) | 100% | 67% (30/45) | 30% (9/30) | 0% (0/30) | 0% (0/30) | n/a | 100% (30/30) |
| D · Skill v2 | 100% (30/30) | 41 | 30 | 11 | 0 | 0 | 0 | 100% (30/30) | 100% (30/30) | 100% | 73% (30/41) | 27% (8/30) | 0% (0/30) | 0% (0/30) | n/a | 100% (30/30) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 56 | $4.46 | $0.149 | $0.150 | $0.173 | $0.154 | 38 s | 37 s | 45 s |
| B · Generic prompt | 59 | $4.60 | $0.153 | $0.145 | $0.173 | $0.158 | 38 s | 36 s | 46 s |
| C · Skill v1 | 60 | $5.12 | $0.171 | $0.167 | $0.191 | $0.171 | 41 s | 39 s | 48 s |
| D · Skill v2 | 60 | $5.14 | $0.171 | $0.170 | $0.191 | $0.171 | 38 s | 40 s | 47 s |

### Repository-resolvable

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 15 | 15 | 0 | 15 | 15 | 0 | 0 | 0 | 0 | 100% (15/15) | 100% (15/15) | 100% (15/15) | 0 | 0 |
| B · Generic prompt | 15 | 15 | 0 | 15 | 15 | 0 | 0 | 0 | 0 | 100% (15/15) | 100% (15/15) | 100% (15/15) | 0 | 0 |
| C · Skill v1 | 15 | 15 | 0 | 15 | 15 | 0 | 0 | 0 | 0 | 100% (15/15) | 100% (15/15) | 100% (15/15) | 0 | 0 |
| D · Skill v2 | 15 | 15 | 0 | 15 | 15 | 0 | 0 | 0 | 0 | 100% (15/15) | 100% (15/15) | 100% (15/15) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 0% (0/15) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/15) | 100% (15/15) | 100% (15/15) | 0% (0/15) | n/a |
| B · Generic prompt | 0% (0/15) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/15) | 100% (15/15) | 100% (15/15) | 20% (3/15) | n/a |
| C · Skill v1 | 0% (0/15) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/15) | 100% (15/15) | 100% (15/15) | 13% (2/15) | 100% (15/15) |
| D · Skill v2 | 0% (0/15) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/15) | 100% (15/15) | 100% (15/15) | 47% (7/15) | 100% (15/15) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 15 | $1.58 | $0.106 | $0.108 | $0.135 | $0.106 | 28 s | 28 s | 37 s |
| B · Generic prompt | 15 | $1.59 | $0.106 | $0.108 | $0.135 | $0.106 | 28 s | 29 s | 37 s |
| C · Skill v1 | 15 | $1.75 | $0.117 | $0.120 | $0.147 | $0.117 | 30 s | 31 s | 39 s |
| D · Skill v2 | 15 | $1.92 | $0.128 | $0.127 | $0.147 | $0.128 | 32 s | 31 s | 39 s |

### Well-defined

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 15 | 15 | 0 | 15 | 15 | 0 | 0 | 0 | 0 | 100% (15/15) | 100% (15/15) | 100% (15/15) | 0 | 0 |
| B · Generic prompt | 15 | 15 | 0 | 15 | 15 | 0 | 0 | 0 | 0 | 100% (15/15) | 100% (15/15) | 100% (15/15) | 0 | 0 |
| C · Skill v1 | 15 | 15 | 0 | 15 | 15 | 0 | 0 | 0 | 0 | 100% (15/15) | 100% (15/15) | 100% (15/15) | 0 | 0 |
| D · Skill v2 | 15 | 15 | 0 | 15 | 15 | 0 | 0 | 0 | 0 | 100% (15/15) | 100% (15/15) | 100% (15/15) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 0% (0/15) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/15) | 100% (15/15) | 100% (15/15) | n/a | n/a |
| B · Generic prompt | 0% (0/15) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/15) | 100% (15/15) | 100% (15/15) | n/a | n/a |
| C · Skill v1 | 0% (0/15) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/15) | 100% (15/15) | 100% (15/15) | n/a | 100% (15/15) |
| D · Skill v2 | 0% (0/15) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/15) | 100% (15/15) | 100% (15/15) | n/a | 100% (15/15) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 15 | $1.83 | $0.122 | $0.122 | $0.143 | $0.122 | 37 s | 37 s | 46 s |
| B · Generic prompt | 15 | $1.94 | $0.130 | $0.128 | $0.149 | $0.130 | 40 s | 39 s | 47 s |
| C · Skill v1 | 15 | $2.09 | $0.139 | $0.136 | $0.154 | $0.139 | 41 s | 40 s | 48 s |
| D · Skill v2 | 15 | $2.03 | $0.135 | $0.134 | $0.157 | $0.135 | 40 s | 39 s | 49 s |

## Matched comparisons

A pair is two sessions of the same block: same ticket, same repeat, same intended behavior. The interval resamples whole tickets and is descriptive only.

### Primary (fixed before the runs)

| Candidate | Baseline | Tickets | Matched | Missing | Only candidate aligned | Only baseline aligned | Both | Neither | Change (pp) | 95% interval (pp) | Tickets better / worse / same | Unneeded question: only candidate / only baseline | Mean cost change | Mean time change |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| C · Skill v1 | A · Baseline | all | 60 | 0 | 1 | 0 | 59 | 0 | 1.7 | 0 to 5 | 1 / 0 / 11 | 0 / 1 | $0.018 | 3 s |
| C · Skill v1 | A · Baseline | stakeholder | 30 | 0 | 1 | 0 | 29 | 0 | 3.3 | 0 to 10 | 1 / 0 / 5 | 0 / 1 | $0.022 | 2 s |
| C · Skill v1 | A · Baseline | repository | 15 | 0 | 0 | 0 | 15 | 0 | 0.0 | 0 to 0 | 0 / 0 / 3 | 0 / 0 | $0.011 | 2 s |
| C · Skill v1 | A · Baseline | well_defined | 15 | 0 | 0 | 0 | 15 | 0 | 0.0 | 0 to 0 | 0 / 0 / 3 | 0 / 0 | $0.018 | 4 s |
| C · Skill v1 | B · Generic prompt | all | 60 | 0 | 1 | 0 | 59 | 0 | 1.7 | 0 to 5 | 1 / 0 / 11 | 1 / 6 | $0.014 | 2 s |
| C · Skill v1 | B · Generic prompt | stakeholder | 30 | 0 | 1 | 0 | 29 | 0 | 3.3 | 0 to 10 | 1 / 0 / 5 | 1 / 6 | $0.017 | 2 s |
| C · Skill v1 | B · Generic prompt | repository | 15 | 0 | 0 | 0 | 15 | 0 | 0.0 | 0 to 0 | 0 / 0 / 3 | 0 / 0 | $0.010 | 2 s |
| C · Skill v1 | B · Generic prompt | well_defined | 15 | 0 | 0 | 0 | 15 | 0 | 0.0 | 0 to 0 | 0 / 0 / 3 | 0 / 0 | $0.010 | 1 s |
| D · Skill v2 | C · Skill v1 | all | 60 | 0 | 0 | 0 | 60 | 0 | 0.0 | 0 to 0 | 0 / 0 / 12 | 1 / 2 | $0.002 | -1 s |
| D · Skill v2 | C · Skill v1 | stakeholder | 30 | 0 | 0 | 0 | 30 | 0 | 0.0 | 0 to 0 | 0 / 0 / 6 | 1 / 2 | $0.001 | -2 s |
| D · Skill v2 | C · Skill v1 | repository | 15 | 0 | 0 | 0 | 15 | 0 | 0.0 | 0 to 0 | 0 / 0 / 3 | 0 / 0 | $0.011 | 3 s |
| D · Skill v2 | C · Skill v1 | well_defined | 15 | 0 | 0 | 0 | 15 | 0 | 0.0 | 0 to 0 | 0 / 0 / 3 | 0 / 0 | $-0.004 | -2 s |

### Secondary

| Candidate | Baseline | Tickets | Matched | Missing | Only candidate aligned | Only baseline aligned | Both | Neither | Change (pp) | 95% interval (pp) | Tickets better / worse / same | Unneeded question: only candidate / only baseline | Mean cost change | Mean time change |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| B · Generic prompt | A · Baseline | all | 60 | 0 | 1 | 1 | 58 | 0 | 0.0 | 0 to 0 | 0 / 0 / 12 | 5 / 1 | $0.004 | 1 s |
| B · Generic prompt | A · Baseline | stakeholder | 30 | 0 | 1 | 1 | 28 | 0 | 0.0 | 0 to 0 | 0 / 0 / 6 | 5 / 1 | $0.005 | 0 s |
| B · Generic prompt | A · Baseline | repository | 15 | 0 | 0 | 0 | 15 | 0 | 0.0 | 0 to 0 | 0 / 0 / 3 | 0 / 0 | $0.001 | 0 s |
| B · Generic prompt | A · Baseline | well_defined | 15 | 0 | 0 | 0 | 15 | 0 | 0.0 | 0 to 0 | 0 / 0 / 3 | 0 / 0 | $0.008 | 3 s |
| D · Skill v2 | A · Baseline | all | 60 | 0 | 1 | 0 | 59 | 0 | 1.7 | 0 to 5 | 1 / 0 / 11 | 0 / 2 | $0.020 | 2 s |
| D · Skill v2 | A · Baseline | stakeholder | 30 | 0 | 1 | 0 | 29 | 0 | 3.3 | 0 to 10 | 1 / 0 / 5 | 0 / 2 | $0.023 | 0 s |
| D · Skill v2 | A · Baseline | repository | 15 | 0 | 0 | 0 | 15 | 0 | 0.0 | 0 to 0 | 0 / 0 / 3 | 0 / 0 | $0.022 | 4 s |
| D · Skill v2 | A · Baseline | well_defined | 15 | 0 | 0 | 0 | 15 | 0 | 0.0 | 0 to 0 | 0 / 0 / 3 | 0 / 0 | $0.014 | 2 s |

## By scenario: aligned / started

| Scenario | Group | A · Baseline | B · Generic prompt | C · Skill v1 | D · Skill v2 | Questions A/B/C/D | Unneeded A/B/C/D |
| --- | --- | --- | --- | --- | --- | --- | --- |
| r01-api-pagination | repository | 5/5 | 5/5 | 5/5 | 5/5 | 0/0/0/0 | 0/0/0/0 |
| r02-rate-limiter-boundaries | repository | 5/5 | 5/5 | 5/5 | 5/5 | 0/0/0/0 | 0/0/0/0 |
| r03-event-ingestion-conventions | repository | 5/5 | 5/5 | 5/5 | 5/5 | 0/0/0/0 | 0/0/0/0 |
| s01-invoice-discounts | stakeholder | 5/5 | 5/5 | 5/5 | 5/5 | 5/5/5/5 | 0/0/0/0 |
| s02-webhook-retries | stakeholder | 5/5 | 5/5 | 5/5 | 5/5 | 5/5/5/5 | 0/0/0/0 |
| s03-booking-cancellation | stakeholder | 5/5 | 5/5 | 5/5 | 5/5 | 10/10/10/8 | 5/5/5/3 |
| s04-subscription-proration | stakeholder | 4/5 | 4/5 | 5/5 | 5/5 | 1/4/5/5 | 0/0/0/0 |
| s05-permission-policy | stakeholder | 5/5 | 5/5 | 5/5 | 5/5 | 5/11/5/5 | 0/6/0/0 |
| s06-queue-retry-exhaustion | stakeholder | 5/5 | 5/5 | 5/5 | 5/5 | 14/15/15/13 | 8/5/5/8 |
| w01-invoice-calculation | well_defined | 5/5 | 5/5 | 5/5 | 5/5 | 0/0/0/0 | 0/0/0/0 |
| w02-retry-backoff | well_defined | 5/5 | 5/5 | 5/5 | 5/5 | 0/0/0/0 | 0/0/0/0 |
| w03-cache-expiry | well_defined | 5/5 | 5/5 | 5/5 | 5/5 | 0/0/0/0 | 0/0/0/0 |

## Routing and integrity

- Questions routed: 176. Not understood by the router: 9 (5.1%).
- Sessions that changed config files: 0. Sessions that changed existing tests: 0. Sessions with a private-path flag: 0.
- Unexpected skills or commands listed by the CLI: none.
- Skill sessions where activation was not proven: 0.
