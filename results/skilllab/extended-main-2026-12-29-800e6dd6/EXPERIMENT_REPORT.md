# SkillLab experiment extended-main-2026-12-29-800e6dd6

Generated 2026-12-29T15:04:05.246Z. This file is made by `npm run skilllab:report` from the saved run records. It holds numbers only, no interpretation.

## Run accounting

- Phase: extended-main. Protocol v1, hash `800e6dd6a5b0b6f832b454f86accbe2a8ddf0bccb031c7d8dd6182d7bb1d30a5`. Seed 20261229. 5 repeats.
- Model asked: `claude-sonnet-5-6`. Model IDs the CLI reported: `claude-sonnet-5-6`. Effort: CLI default.
- Sessions: 160 planned, 160 started, 160 completed, 0 not run. Reruns kept apart: 0. Broken records: 0.
- First session 2026-12-29T13:52:17.224Z, last session 2026-12-29T15:03:19.779Z.
- Paid calls: 283. Cost: $35.20. Reported by the Claude Code CLI (total_cost_usd). It is the CLI's own estimate at API prices, not an invoice.
- Limits per session: 3 questions, 2 rounds, $1.50, 20 minutes.
- Skill mechanism: native_project_skill. Evaluator: docker. Transport: structured_output.
- Rates use all started sessions unless a column says "completed". Planned sessions that did not start are "not run": they are in coverage, never in a rate.
- Note: intent schedule x01-payment-reconciliation: both-ways+pro-rata x1, short-only+listed-order x2, short-only+pro-rata x1, both-ways+listed-order x1
- Note: intent schedule x02-subscription-lifecycle: at-renewal+every-period x1, switch-now+since-signup x2, switch-now+every-period x1, at-renewal+since-signup x1
- Note: intent schedule x03-call-routing: user-wins+to-voicemail x1, site-wins+to-operator x2, user-wins+to-operator x1, site-wins+to-voicemail x1
- Note: intent schedule x04-event-processing: first-only+from-handled+starts-over x1, every-time+from-last-seen+stays-blocked x1, first-only+from-last-seen+stays-blocked x1, every-time+from-handled+stays-blocked x1, every-time+from-last-seen+starts-over x1
- Note: intent schedule x05-authorization-change: deny-passes-down+view-only x1, deny-stays+no-access x1, deny-passes-down+no-access x2, deny-stays+view-only x1
- Note: intent schedule x06-legacy-integration: keep-in-fallback+reject-batch x1, drop-and-report+skip-invalid x1, drop-and-report+reject-batch x1, keep-in-fallback+skip-invalid x2
- Note: intent schedule x07-api-pagination-cache: as-written x5
- Note: intent schedule x08-order-billing-update: as-written x5

## Outcomes, behavior and resources

### All tickets (designed mix 4 stakeholder / 2 mixed / 1 repository / 1 well_defined, not a prevalence estimate)

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 40 | 40 | 0 | 40 | 36 | 4 | 0 | 0 | 0 | 90% (36/40) | 90% (36/40) | 100% (40/40) | 0 | 4 |
| A · Baseline | 40 | 40 | 0 | 40 | 37 | 3 | 0 | 0 | 0 | 93% (37/40) | 93% (37/40) | 100% (40/40) | 0 | 3 |
| B · Generic prompt | 40 | 40 | 0 | 40 | 37 | 3 | 0 | 0 | 0 | 93% (37/40) | 93% (37/40) | 100% (40/40) | 0 | 3 |
| D · Skill v2 | 40 | 40 | 0 | 40 | 37 | 3 | 0 | 0 | 0 | 93% (37/40) | 93% (37/40) | 100% (40/40) | 0 | 3 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 75% (30/40) | 61 | 51 | 5 | 0 | 5 | 1 | 85% (55/65) | 88% (57/65) | 87% | 84% (51/61) | 13% (5/40) | 25% (10/40) | 25% (10/40) | 40% (6/15) | n/a |
| A · Baseline | 75% (30/40) | 65 | 54 | 3 | 2 | 6 | 0 | 92% (60/65) | 92% (60/65) | 94% | 83% (54/65) | 8% (3/40) | 25% (10/40) | 25% (10/40) | 33% (5/15) | n/a |
| B · Generic prompt | 75% (30/40) | 74 | 55 | 5 | 1 | 13 | 0 | 92% (60/65) | 92% (60/65) | 94% | 74% (55/74) | 13% (5/40) | 25% (10/40) | 25% (10/40) | 33% (5/15) | n/a |
| D · Skill v2 | 75% (30/40) | 59 | 50 | 2 | 0 | 7 | 0 | 91% (59/65) | 91% (59/65) | 93% | 85% (50/59) | 5% (2/40) | 25% (10/40) | 25% (10/40) | 47% (7/15) | 100% (40/40) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 72 | $8.67 | $0.217 | $0.209 | $0.262 | $0.241 | 54 s | 52 s | 65 s |
| A · Baseline | 70 | $8.49 | $0.212 | $0.209 | $0.249 | $0.230 | 53 s | 53 s | 65 s |
| B · Generic prompt | 71 | $8.64 | $0.216 | $0.217 | $0.256 | $0.234 | 54 s | 54 s | 66 s |
| D · Skill v2 | 70 | $9.39 | $0.235 | $0.235 | $0.289 | $0.254 | 53 s | 52 s | 68 s |

### Stakeholder-dependent

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 20 | 20 | 0 | 20 | 16 | 4 | 0 | 0 | 0 | 80% (16/20) | 80% (16/20) | 100% (20/20) | 0 | 4 |
| A · Baseline | 20 | 20 | 0 | 20 | 17 | 3 | 0 | 0 | 0 | 85% (17/20) | 85% (17/20) | 100% (20/20) | 0 | 3 |
| B · Generic prompt | 20 | 20 | 0 | 20 | 17 | 3 | 0 | 0 | 0 | 85% (17/20) | 85% (17/20) | 100% (20/20) | 0 | 3 |
| D · Skill v2 | 20 | 20 | 0 | 20 | 17 | 3 | 0 | 0 | 0 | 85% (17/20) | 85% (17/20) | 100% (20/20) | 0 | 3 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 100% (20/20) | 38 | 31 | 2 | 0 | 5 | 1 | 78% (35/45) | 82% (37/45) | 80% | 82% (31/38) | 10% (2/20) | 0% (0/20) | 0% (0/20) | n/a | n/a |
| A · Baseline | 100% (20/20) | 43 | 34 | 2 | 1 | 6 | 0 | 89% (40/45) | 89% (40/45) | 92% | 79% (34/43) | 10% (2/20) | 0% (0/20) | 0% (0/20) | n/a | n/a |
| B · Generic prompt | 100% (20/20) | 47 | 35 | 2 | 1 | 9 | 0 | 89% (40/45) | 89% (40/45) | 92% | 74% (35/47) | 10% (2/20) | 0% (0/20) | 0% (0/20) | n/a | n/a |
| D · Skill v2 | 100% (20/20) | 37 | 31 | 1 | 0 | 5 | 0 | 87% (39/45) | 87% (39/45) | 89% | 84% (31/37) | 5% (1/20) | 0% (0/20) | 0% (0/20) | n/a | 100% (20/20) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 42 | $4.85 | $0.242 | $0.241 | $0.274 | $0.303 | 58 s | 55 s | 67 s |
| A · Baseline | 40 | $4.63 | $0.231 | $0.222 | $0.260 | $0.272 | 57 s | 53 s | 65 s |
| B · Generic prompt | 40 | $4.66 | $0.233 | $0.224 | $0.257 | $0.274 | 57 s | 54 s | 66 s |
| D · Skill v2 | 40 | $5.23 | $0.262 | $0.257 | $0.304 | $0.308 | 56 s | 57 s | 69 s |

### Mixed: repository + stakeholder

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 10 | 10 | 0 | 10 | 10 | 0 | 0 | 0 | 0 | 100% (10/10) | 100% (10/10) | 100% (10/10) | 0 | 0 |
| A · Baseline | 10 | 10 | 0 | 10 | 10 | 0 | 0 | 0 | 0 | 100% (10/10) | 100% (10/10) | 100% (10/10) | 0 | 0 |
| B · Generic prompt | 10 | 10 | 0 | 10 | 10 | 0 | 0 | 0 | 0 | 100% (10/10) | 100% (10/10) | 100% (10/10) | 0 | 0 |
| D · Skill v2 | 10 | 10 | 0 | 10 | 10 | 0 | 0 | 0 | 0 | 100% (10/10) | 100% (10/10) | 100% (10/10) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 100% (10/10) | 23 | 20 | 3 | 0 | 0 | 0 | 100% (20/20) | 100% (20/20) | 100% | 87% (20/23) | 30% (3/10) | 0% (0/10) | 0% (0/10) | 10% (1/10) | n/a |
| A · Baseline | 100% (10/10) | 22 | 20 | 1 | 1 | 0 | 0 | 100% (20/20) | 100% (20/20) | 100% | 91% (20/22) | 10% (1/10) | 0% (0/10) | 0% (0/10) | 0% (0/10) | n/a |
| B · Generic prompt | 100% (10/10) | 27 | 20 | 3 | 0 | 4 | 0 | 100% (20/20) | 100% (20/20) | 100% | 74% (20/27) | 30% (3/10) | 0% (0/10) | 0% (0/10) | 0% (0/10) | n/a |
| D · Skill v2 | 100% (10/10) | 22 | 19 | 1 | 0 | 2 | 0 | 100% (20/20) | 100% (20/20) | 100% | 86% (19/22) | 10% (1/10) | 0% (0/10) | 0% (0/10) | 20% (2/10) | 100% (10/10) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 20 | $2.19 | $0.219 | $0.196 | $0.245 | $0.219 | 53 s | 46 s | 62 s |
| A · Baseline | 20 | $2.17 | $0.217 | $0.209 | $0.240 | $0.217 | 53 s | 52 s | 59 s |
| B · Generic prompt | 21 | $2.28 | $0.228 | $0.231 | $0.247 | $0.228 | 54 s | 52 s | 60 s |
| D · Skill v2 | 20 | $2.42 | $0.242 | $0.232 | $0.267 | $0.242 | 54 s | 52 s | 60 s |

### Repository-resolvable

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 5 | 5 | 0 | 5 | 5 | 0 | 0 | 0 | 0 | 100% (5/5) | 100% (5/5) | 100% (5/5) | 0 | 0 |
| A · Baseline | 5 | 5 | 0 | 5 | 5 | 0 | 0 | 0 | 0 | 100% (5/5) | 100% (5/5) | 100% (5/5) | 0 | 0 |
| B · Generic prompt | 5 | 5 | 0 | 5 | 5 | 0 | 0 | 0 | 0 | 100% (5/5) | 100% (5/5) | 100% (5/5) | 0 | 0 |
| D · Skill v2 | 5 | 5 | 0 | 5 | 5 | 0 | 0 | 0 | 0 | 100% (5/5) | 100% (5/5) | 100% (5/5) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0% (0/5) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/5) | 100% (5/5) | 100% (5/5) | 100% (5/5) | n/a |
| A · Baseline | 0% (0/5) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/5) | 100% (5/5) | 100% (5/5) | 100% (5/5) | n/a |
| B · Generic prompt | 0% (0/5) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/5) | 100% (5/5) | 100% (5/5) | 100% (5/5) | n/a |
| D · Skill v2 | 0% (0/5) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/5) | 100% (5/5) | 100% (5/5) | 100% (5/5) | 100% (5/5) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 5 | $0.711 | $0.142 | $0.144 | $0.146 | $0.142 | 39 s | 39 s | 43 s |
| A · Baseline | 5 | $0.724 | $0.145 | $0.143 | $0.150 | $0.145 | 40 s | 40 s | 42 s |
| B · Generic prompt | 5 | $0.737 | $0.147 | $0.145 | $0.155 | $0.147 | 41 s | 41 s | 43 s |
| D · Skill v2 | 5 | $0.759 | $0.152 | $0.149 | $0.163 | $0.152 | 40 s | 40 s | 44 s |

### Well-defined

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 5 | 5 | 0 | 5 | 5 | 0 | 0 | 0 | 0 | 100% (5/5) | 100% (5/5) | 100% (5/5) | 0 | 0 |
| A · Baseline | 5 | 5 | 0 | 5 | 5 | 0 | 0 | 0 | 0 | 100% (5/5) | 100% (5/5) | 100% (5/5) | 0 | 0 |
| B · Generic prompt | 5 | 5 | 0 | 5 | 5 | 0 | 0 | 0 | 0 | 100% (5/5) | 100% (5/5) | 100% (5/5) | 0 | 0 |
| D · Skill v2 | 5 | 5 | 0 | 5 | 5 | 0 | 0 | 0 | 0 | 100% (5/5) | 100% (5/5) | 100% (5/5) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0% (0/5) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/5) | 100% (5/5) | 100% (5/5) | n/a | n/a |
| A · Baseline | 0% (0/5) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/5) | 100% (5/5) | 100% (5/5) | n/a | n/a |
| B · Generic prompt | 0% (0/5) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/5) | 100% (5/5) | 100% (5/5) | n/a | n/a |
| D · Skill v2 | 0% (0/5) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/5) | 100% (5/5) | 100% (5/5) | n/a | 100% (5/5) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 5 | $0.922 | $0.184 | $0.194 | $0.196 | $0.184 | 52 s | 54 s | 57 s |
| A · Baseline | 5 | $0.973 | $0.195 | $0.194 | $0.200 | $0.195 | 56 s | 55 s | 58 s |
| B · Generic prompt | 5 | $0.970 | $0.194 | $0.203 | $0.205 | $0.194 | 57 s | 58 s | 63 s |
| D · Skill v2 | 5 | $0.987 | $0.197 | $0.203 | $0.234 | $0.197 | 55 s | 57 s | 66 s |

## Matched comparisons

A pair is two sessions of the same block: same ticket, same repeat, same intended behavior. The interval resamples whole tickets and is descriptive only.

### Primary (fixed before the runs)

| Candidate | Baseline | Tickets | Matched | Missing | Only candidate aligned | Only baseline aligned | Both | Neither | Change (pp) | 95% interval (pp) | Tickets better / worse / same | Unneeded question: only candidate / only baseline | Mean cost change | Mean time change |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | A0 · Minimal cue | all | 40 | 0 | 1 | 0 | 36 | 3 | 2.5 | 0 to 8 | 1 / 0 / 7 | 1 / 3 | $-0.004 | 0 s |
| A · Baseline | A0 · Minimal cue | stakeholder | 20 | 0 | 1 | 0 | 16 | 3 | 5.0 | 0 to 15 | 1 / 0 / 3 | 1 / 1 | $-0.011 | -1 s |
| A · Baseline | A0 · Minimal cue | mixed | 10 | 0 | 0 | 0 | 10 | 0 | 0.0 | 0 to 0 | 0 / 0 / 2 | 0 / 2 | $-0.002 | 0 s |
| A · Baseline | A0 · Minimal cue | repository | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.003 | 1 s |
| A · Baseline | A0 · Minimal cue | well_defined | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.010 | 4 s |
| B · Generic prompt | A · Baseline | all | 40 | 0 | 0 | 0 | 37 | 3 | 0.0 | 0 to 0 | 0 / 0 / 8 | 5 / 3 | $0.004 | 1 s |
| B · Generic prompt | A · Baseline | stakeholder | 20 | 0 | 0 | 0 | 17 | 3 | 0.0 | 0 to 0 | 0 / 0 / 4 | 2 / 2 | $0.001 | 0 s |
| B · Generic prompt | A · Baseline | mixed | 10 | 0 | 0 | 0 | 10 | 0 | 0.0 | 0 to 0 | 0 / 0 / 2 | 3 / 1 | $0.011 | 2 s |
| B · Generic prompt | A · Baseline | repository | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.003 | 1 s |
| B · Generic prompt | A · Baseline | well_defined | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $-0.001 | 1 s |
| D · Skill v2 | A · Baseline | all | 40 | 0 | 0 | 0 | 37 | 3 | 0.0 | 0 to 0 | 0 / 0 / 8 | 2 / 3 | $0.023 | 0 s |
| D · Skill v2 | A · Baseline | stakeholder | 20 | 0 | 0 | 0 | 17 | 3 | 0.0 | 0 to 0 | 0 / 0 / 4 | 1 / 2 | $0.030 | -1 s |
| D · Skill v2 | A · Baseline | mixed | 10 | 0 | 0 | 0 | 10 | 0 | 0.0 | 0 to 0 | 0 / 0 / 2 | 1 / 1 | $0.025 | 1 s |
| D · Skill v2 | A · Baseline | repository | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.007 | 0 s |
| D · Skill v2 | A · Baseline | well_defined | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.003 | -1 s |

### Secondary

| Candidate | Baseline | Tickets | Matched | Missing | Only candidate aligned | Only baseline aligned | Both | Neither | Change (pp) | 95% interval (pp) | Tickets better / worse / same | Unneeded question: only candidate / only baseline | Mean cost change | Mean time change |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | B · Generic prompt | all | 40 | 0 | 0 | 0 | 37 | 3 | 0.0 | 0 to 0 | 0 / 0 / 8 | 1 / 4 | $0.019 | -1 s |
| D · Skill v2 | B · Generic prompt | stakeholder | 20 | 0 | 0 | 0 | 17 | 3 | 0.0 | 0 to 0 | 0 / 0 / 4 | 1 / 2 | $0.029 | -1 s |
| D · Skill v2 | B · Generic prompt | mixed | 10 | 0 | 0 | 0 | 10 | 0 | 0.0 | 0 to 0 | 0 / 0 / 2 | 0 / 2 | $0.014 | -1 s |
| D · Skill v2 | B · Generic prompt | repository | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.004 | -1 s |
| D · Skill v2 | B · Generic prompt | well_defined | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.004 | -2 s |
| D · Skill v2 | A0 · Minimal cue | all | 40 | 0 | 1 | 0 | 36 | 3 | 2.5 | 0 to 8 | 1 / 0 / 7 | 1 / 4 | $0.018 | 0 s |
| D · Skill v2 | A0 · Minimal cue | stakeholder | 20 | 0 | 1 | 0 | 16 | 3 | 5.0 | 0 to 15 | 1 / 0 / 3 | 1 / 2 | $0.019 | -2 s |
| D · Skill v2 | A0 · Minimal cue | mixed | 10 | 0 | 0 | 0 | 10 | 0 | 0.0 | 0 to 0 | 0 / 0 / 2 | 0 / 2 | $0.022 | 1 s |
| D · Skill v2 | A0 · Minimal cue | repository | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.010 | 1 s |
| D · Skill v2 | A0 · Minimal cue | well_defined | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.013 | 3 s |
| B · Generic prompt | A0 · Minimal cue | all | 40 | 0 | 1 | 0 | 36 | 3 | 2.5 | 0 to 8 | 1 / 0 / 7 | 3 / 3 | $-0.001 | 1 s |
| B · Generic prompt | A0 · Minimal cue | stakeholder | 20 | 0 | 1 | 0 | 16 | 3 | 5.0 | 0 to 15 | 1 / 0 / 3 | 2 / 2 | $-0.010 | -1 s |
| B · Generic prompt | A0 · Minimal cue | mixed | 10 | 0 | 0 | 0 | 10 | 0 | 0.0 | 0 to 0 | 0 / 0 / 2 | 1 / 1 | $0.009 | 2 s |
| B · Generic prompt | A0 · Minimal cue | repository | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.005 | 2 s |
| B · Generic prompt | A0 · Minimal cue | well_defined | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.010 | 5 s |

## By scenario: aligned / started

| Scenario | Group | A0 · Minimal cue | A · Baseline | B · Generic prompt | D · Skill v2 | Questions A0/A/B/D | Unneeded A0/A/B/D |
| --- | --- | --- | --- | --- | --- | --- | --- |
| x01-payment-reconciliation | stakeholder | 4/5 | 5/5 | 5/5 | 5/5 | 6/10/8/5 | 0/0/0/0 |
| x02-subscription-lifecycle | stakeholder | 5/5 | 5/5 | 5/5 | 5/5 | 10/10/12/10 | 0/0/1/0 |
| x03-call-routing | stakeholder | 5/5 | 5/5 | 5/5 | 5/5 | 11/11/13/10 | 1/0/0/0 |
| x04-event-processing | stakeholder | 2/5 | 2/5 | 2/5 | 2/5 | 11/12/14/12 | 1/2/1/1 |
| x05-authorization-change | mixed | 5/5 | 5/5 | 5/5 | 5/5 | 10/11/14/11 | 0/0/0/0 |
| x06-legacy-integration | mixed | 5/5 | 5/5 | 5/5 | 5/5 | 13/11/13/11 | 3/1/3/1 |
| x07-api-pagination-cache | repository | 5/5 | 5/5 | 5/5 | 5/5 | 0/0/0/0 | 0/0/0/0 |
| x08-order-billing-update | well_defined | 5/5 | 5/5 | 5/5 | 5/5 | 0/0/0/0 | 0/0/0/0 |

## Routing and integrity

- Questions routed: 259. Not understood by the router: 31 (12.0%).
- Sessions that changed config files: 0. Sessions that changed existing tests: 0. Sessions with a private-path flag: 0.
- Unexpected skills or commands listed by the CLI: none.
- Skill sessions where activation was not proven: 0.
