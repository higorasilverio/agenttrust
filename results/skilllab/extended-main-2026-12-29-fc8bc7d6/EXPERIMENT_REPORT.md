# SkillLab experiment extended-main-2026-12-29-fc8bc7d6

Generated 2026-12-29T17:14:26.383Z. This file is made by `npm run skilllab:report` from the saved run records. It holds numbers only, no interpretation.

## Run accounting

- Phase: extended-main. Protocol v1, hash `fc8bc7d656a44ff69d8feaab77de1c1fa0f8875b8516245110a0bb6afd5376a5`. Seed 20261229. 5 repeats.
- Model asked: `claude-haiku-5-5`. Model IDs the CLI reported: `claude-haiku-5-5`. Effort: CLI default.
- Sessions: 160 planned, 160 started, 156 completed, 0 not run. Reruns kept apart: 2. Broken records: 0.
- First session 2026-12-29T15:51:30.217Z, last session 2026-12-29T17:11:14.716Z.
- Paid calls: 193. Cost: $2.61. Reported by the Claude Code CLI (total_cost_usd). It is the CLI's own estimate at API prices, not an invoice.
- Limits per session: 3 questions, 2 rounds, $1.50, 20 minutes.
- Skill mechanism: native_project_skill. Evaluator: docker. Transport: structured_output.
- Rates use all started sessions unless a column says "completed". Planned sessions that did not start are "not run": they are in coverage, never in a rate.
- Note: Cheaper-model replication of extended-main-2026-12-29-800e6dd6. Same tickets, arms, seed and limits. Only the model differs. Reported apart, never pooled.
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
| A0 · Minimal cue | 40 | 40 | 0 | 40 | 17 | 15 | 0 | 8 | 0 | 43% (17/40) | 43% (17/40) | 100% (40/40) | 0 | 23 |
| A · Baseline | 40 | 40 | 0 | 40 | 16 | 15 | 0 | 9 | 0 | 40% (16/40) | 40% (16/40) | 100% (40/40) | 0 | 24 |
| B · Generic prompt | 40 | 40 | 0 | 40 | 24 | 11 | 0 | 5 | 0 | 60% (24/40) | 60% (24/40) | 100% (40/40) | 0 | 16 |
| D · Skill v2 | 40 | 40 | 0 | 36 | 24 | 9 | 0 | 3 | 4 | 60% (24/40) | 67% (24/36) | 98% (39/40) | 0 | 12 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0% (0/40) | 0 | 0 | 0 | 0 | 0 | 0 | 0% (0/65) | 0% (0/65) | 0% | n/a | 0% (0/40) | 100% (40/40) | 43% (17/40) | 100% (15/15) | n/a |
| A · Baseline | 0% (0/40) | 0 | 0 | 0 | 0 | 0 | 0 | 0% (0/65) | 0% (0/65) | 0% | n/a | 0% (0/40) | 100% (40/40) | 40% (16/40) | 100% (15/15) | n/a |
| B · Generic prompt | 28% (11/40) | 24 | 18 | 3 | 1 | 2 | 2 | 29% (19/65) | 32% (21/65) | 30% | 75% (18/24) | 5% (2/40) | 73% (29/40) | 35% (14/40) | 100% (15/15) | n/a |
| D · Skill v2 | 55% (22/40) | 35 | 30 | 1 | 0 | 4 | 22 | 22% (14/65) | 54% (35/65) | 23% | 86% (30/35) | 3% (1/40) | 45% (18/40) | 23% (9/40) | 93% (14/15) | 100% (40/40) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 40 | $0.506 | $0.013 | $0.013 | $0.015 | $0.030 | 52 s | 52 s | 64 s |
| A · Baseline | 40 | $0.509 | $0.013 | $0.013 | $0.015 | $0.032 | 52 s | 52 s | 65 s |
| B · Generic prompt | 51 | $0.636 | $0.016 | $0.015 | $0.022 | $0.027 | 60 s | 61 s | 73 s |
| D · Skill v2 | 62 | $0.962 | $0.024 | $0.018 | $0.040 | $0.040 | 77 s | 68 s | 95 s |

### Stakeholder-dependent

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 20 | 20 | 0 | 20 | 3 | 10 | 0 | 7 | 0 | 15% (3/20) | 15% (3/20) | 100% (20/20) | 0 | 17 |
| A · Baseline | 20 | 20 | 0 | 20 | 3 | 10 | 0 | 7 | 0 | 15% (3/20) | 15% (3/20) | 100% (20/20) | 0 | 17 |
| B · Generic prompt | 20 | 20 | 0 | 20 | 9 | 7 | 0 | 4 | 0 | 45% (9/20) | 45% (9/20) | 100% (20/20) | 0 | 11 |
| D · Skill v2 | 20 | 20 | 0 | 19 | 10 | 7 | 0 | 2 | 1 | 50% (10/20) | 53% (10/19) | 100% (20/20) | 0 | 9 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0% (0/20) | 0 | 0 | 0 | 0 | 0 | 0 | 0% (0/45) | 0% (0/45) | 0% | n/a | 0% (0/20) | 100% (20/20) | 15% (3/20) | n/a | n/a |
| A · Baseline | 0% (0/20) | 0 | 0 | 0 | 0 | 0 | 0 | 0% (0/45) | 0% (0/45) | 0% | n/a | 0% (0/20) | 100% (20/20) | 15% (3/20) | n/a | n/a |
| B · Generic prompt | 35% (7/20) | 15 | 11 | 1 | 1 | 2 | 2 | 24% (11/45) | 29% (13/45) | 25% | 73% (11/15) | 5% (1/20) | 65% (13/20) | 10% (2/20) | n/a | n/a |
| D · Skill v2 | 65% (13/20) | 22 | 18 | 1 | 0 | 3 | 17 | 11% (5/45) | 47% (21/45) | 13% | 82% (18/22) | 5% (1/20) | 35% (7/20) | 0% (0/20) | n/a | 100% (20/20) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 20 | $0.278 | $0.014 | $0.013 | $0.017 | $0.093 | 57 s | 54 s | 71 s |
| A · Baseline | 20 | $0.272 | $0.014 | $0.013 | $0.016 | $0.091 | 56 s | 55 s | 65 s |
| B · Generic prompt | 27 | $0.354 | $0.018 | $0.016 | $0.022 | $0.039 | 67 s | 66 s | 77 s |
| D · Skill v2 | 33 | $0.551 | $0.028 | $0.022 | $0.040 | $0.055 | 81 s | 80 s | 95 s |

### Mixed: repository + stakeholder

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 10 | 10 | 0 | 10 | 4 | 5 | 0 | 1 | 0 | 40% (4/10) | 40% (4/10) | 100% (10/10) | 0 | 6 |
| A · Baseline | 10 | 10 | 0 | 10 | 3 | 5 | 0 | 2 | 0 | 30% (3/10) | 30% (3/10) | 100% (10/10) | 0 | 7 |
| B · Generic prompt | 10 | 10 | 0 | 10 | 5 | 4 | 0 | 1 | 0 | 50% (5/10) | 50% (5/10) | 100% (10/10) | 0 | 5 |
| D · Skill v2 | 10 | 10 | 0 | 8 | 5 | 2 | 0 | 1 | 2 | 50% (5/10) | 63% (5/8) | 90% (9/10) | 0 | 3 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0% (0/10) | 0 | 0 | 0 | 0 | 0 | 0 | 0% (0/20) | 0% (0/20) | 0% | n/a | 0% (0/10) | 100% (10/10) | 40% (4/10) | 100% (10/10) | n/a |
| A · Baseline | 0% (0/10) | 0 | 0 | 0 | 0 | 0 | 0 | 0% (0/20) | 0% (0/20) | 0% | n/a | 0% (0/10) | 100% (10/10) | 30% (3/10) | 100% (10/10) | n/a |
| B · Generic prompt | 40% (4/10) | 9 | 7 | 2 | 0 | 0 | 0 | 40% (8/20) | 40% (8/20) | 40% | 78% (7/9) | 10% (1/10) | 60% (6/10) | 20% (2/10) | 100% (10/10) | n/a |
| D · Skill v2 | 90% (9/10) | 13 | 12 | 0 | 0 | 1 | 5 | 45% (9/20) | 70% (14/20) | 45% | 92% (12/13) | 0% (0/10) | 10% (1/10) | 0% (0/10) | 90% (9/10) | 100% (10/10) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 10 | $0.112 | $0.011 | $0.010 | $0.015 | $0.028 | 47 s | 40 s | 64 s |
| A · Baseline | 10 | $0.113 | $0.011 | $0.009 | $0.015 | $0.038 | 48 s | 37 s | 65 s |
| B · Generic prompt | 14 | $0.152 | $0.015 | $0.015 | $0.023 | $0.030 | 56 s | 49 s | 73 s |
| D · Skill v2 | 19 | $0.221 | $0.022 | $0.017 | $0.034 | $0.044 | 66 s | 55 s | 83 s |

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
| A0 · Minimal cue | 5 | $0.049 | $0.010 | $0.010 | $0.010 | $0.010 | 36 s | 35 s | 40 s |
| A · Baseline | 5 | $0.054 | $0.011 | $0.011 | $0.012 | $0.011 | 38 s | 37 s | 44 s |
| B · Generic prompt | 5 | $0.053 | $0.011 | $0.011 | $0.011 | $0.011 | 40 s | 41 s | 43 s |
| D · Skill v2 | 5 | $0.056 | $0.011 | $0.012 | $0.012 | $0.011 | 39 s | 37 s | 42 s |

### Well-defined

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 5 | 5 | 0 | 5 | 5 | 0 | 0 | 0 | 0 | 100% (5/5) | 100% (5/5) | 100% (5/5) | 0 | 0 |
| A · Baseline | 5 | 5 | 0 | 5 | 5 | 0 | 0 | 0 | 0 | 100% (5/5) | 100% (5/5) | 100% (5/5) | 0 | 0 |
| B · Generic prompt | 5 | 5 | 0 | 5 | 5 | 0 | 0 | 0 | 0 | 100% (5/5) | 100% (5/5) | 100% (5/5) | 0 | 0 |
| D · Skill v2 | 5 | 5 | 0 | 4 | 4 | 0 | 0 | 0 | 1 | 80% (4/5) | 100% (4/4) | 100% (5/5) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0% (0/5) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/5) | 100% (5/5) | 100% (5/5) | n/a | n/a |
| A · Baseline | 0% (0/5) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/5) | 100% (5/5) | 100% (5/5) | n/a | n/a |
| B · Generic prompt | 0% (0/5) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/5) | 100% (5/5) | 100% (5/5) | n/a | n/a |
| D · Skill v2 | 0% (0/5) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/5) | 100% (5/5) | 80% (4/5) | n/a | 100% (5/5) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 5 | $0.067 | $0.013 | $0.013 | $0.014 | $0.013 | 52 s | 52 s | 60 s |
| A · Baseline | 5 | $0.071 | $0.014 | $0.015 | $0.016 | $0.014 | 55 s | 56 s | 60 s |
| B · Generic prompt | 5 | $0.076 | $0.015 | $0.015 | $0.018 | $0.015 | 59 s | 58 s | 71 s |
| D · Skill v2 | 5 | $0.135 | $0.027 | $0.013 | $0.080 | $0.034 | 123 s | 50 s | 404 s |

## Matched comparisons

A pair is two sessions of the same block: same ticket, same repeat, same intended behavior. The interval resamples whole tickets and is descriptive only.

### Primary (fixed before the runs)

| Candidate | Baseline | Tickets | Matched | Missing | Only candidate aligned | Only baseline aligned | Both | Neither | Change (pp) | 95% interval (pp) | Tickets better / worse / same | Unneeded question: only candidate / only baseline | Mean cost change | Mean time change |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | A0 · Minimal cue | all | 40 | 0 | 1 | 2 | 15 | 22 | -2.5 | -8 to 0 | 0 / 1 / 7 | 0 / 0 | $0.000 | 0 s |
| A · Baseline | A0 · Minimal cue | stakeholder | 20 | 0 | 1 | 1 | 2 | 16 | 0.0 | 0 to 0 | 0 / 0 / 4 | 0 / 0 | $-0.000 | -1 s |
| A · Baseline | A0 · Minimal cue | mixed | 10 | 0 | 0 | 1 | 3 | 6 | -10.0 | -20 to 0 | 0 / 1 / 1 | 0 / 0 | $0.000 | 0 s |
| A · Baseline | A0 · Minimal cue | repository | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.001 | 2 s |
| A · Baseline | A0 · Minimal cue | well_defined | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.001 | 2 s |
| B · Generic prompt | A · Baseline | all | 40 | 0 | 9 | 1 | 15 | 15 | 20.0 | 8 to 35 | 5 / 0 / 3 | 2 / 0 | $0.003 | 8 s |
| B · Generic prompt | A · Baseline | stakeholder | 20 | 0 | 6 | 0 | 3 | 11 | 30.0 | 10 to 50 | 3 / 0 / 1 | 1 / 0 | $0.004 | 10 s |
| B · Generic prompt | A · Baseline | mixed | 10 | 0 | 3 | 1 | 2 | 4 | 20.0 | 20 to 20 | 2 / 0 / 0 | 1 / 0 | $0.004 | 9 s |
| B · Generic prompt | A · Baseline | repository | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $-0.000 | 2 s |
| B · Generic prompt | A · Baseline | well_defined | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.001 | 5 s |
| D · Skill v2 | A · Baseline | all | 40 | 0 | 11 | 3 | 13 | 13 | 20.0 | -3 to 43 | 5 / 2 / 1 | 1 / 0 | $0.011 | 26 s |
| D · Skill v2 | A · Baseline | stakeholder | 20 | 0 | 8 | 1 | 2 | 9 | 35.0 | 0 to 70 | 3 / 1 / 0 | 1 / 0 | $0.014 | 25 s |
| D · Skill v2 | A · Baseline | mixed | 10 | 0 | 3 | 1 | 2 | 4 | 20.0 | 20 to 20 | 2 / 0 / 0 | 0 / 0 | $0.011 | 19 s |
| D · Skill v2 | A · Baseline | repository | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.000 | 1 s |
| D · Skill v2 | A · Baseline | well_defined | 5 | 0 | 0 | 1 | 4 | 0 | -20.0 | n/a | 0 / 1 / 0 | 0 / 0 | $0.013 | 69 s |

### Secondary

| Candidate | Baseline | Tickets | Matched | Missing | Only candidate aligned | Only baseline aligned | Both | Neither | Change (pp) | 95% interval (pp) | Tickets better / worse / same | Unneeded question: only candidate / only baseline | Mean cost change | Mean time change |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | B · Generic prompt | all | 40 | 0 | 6 | 6 | 18 | 10 | 0.0 | -13 to 18 | 1 / 3 / 4 | 1 / 2 | $0.008 | 18 s |
| D · Skill v2 | B · Generic prompt | stakeholder | 20 | 0 | 4 | 3 | 6 | 7 | 5.0 | -20 to 40 | 1 / 2 / 1 | 1 / 1 | $0.010 | 14 s |
| D · Skill v2 | B · Generic prompt | mixed | 10 | 0 | 2 | 2 | 3 | 3 | 0.0 | 0 to 0 | 0 / 0 / 2 | 0 / 1 | $0.007 | 10 s |
| D · Skill v2 | B · Generic prompt | repository | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.001 | -2 s |
| D · Skill v2 | B · Generic prompt | well_defined | 5 | 0 | 0 | 1 | 4 | 0 | -20.0 | n/a | 0 / 1 / 0 | 0 / 0 | $0.012 | 64 s |
| D · Skill v2 | A0 · Minimal cue | all | 40 | 0 | 10 | 3 | 14 | 13 | 17.5 | -5 to 43 | 4 / 2 / 2 | 1 / 0 | $0.011 | 26 s |
| D · Skill v2 | A0 · Minimal cue | stakeholder | 20 | 0 | 8 | 1 | 2 | 9 | 35.0 | 0 to 70 | 3 / 1 / 0 | 1 / 0 | $0.014 | 24 s |
| D · Skill v2 | A0 · Minimal cue | mixed | 10 | 0 | 2 | 1 | 3 | 4 | 10.0 | 0 to 20 | 1 / 0 / 1 | 0 / 0 | $0.011 | 19 s |
| D · Skill v2 | A0 · Minimal cue | repository | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.001 | 3 s |
| D · Skill v2 | A0 · Minimal cue | well_defined | 5 | 0 | 0 | 1 | 4 | 0 | -20.0 | n/a | 0 / 1 / 0 | 0 / 0 | $0.014 | 71 s |
| B · Generic prompt | A0 · Minimal cue | all | 40 | 0 | 8 | 1 | 16 | 15 | 17.5 | 5 to 33 | 4 / 0 / 4 | 2 / 0 | $0.003 | 8 s |
| B · Generic prompt | A0 · Minimal cue | stakeholder | 20 | 0 | 6 | 0 | 3 | 11 | 30.0 | 10 to 50 | 3 / 0 / 1 | 1 / 0 | $0.004 | 9 s |
| B · Generic prompt | A0 · Minimal cue | mixed | 10 | 0 | 2 | 1 | 3 | 4 | 10.0 | 0 to 20 | 1 / 0 / 1 | 1 / 0 | $0.004 | 9 s |
| B · Generic prompt | A0 · Minimal cue | repository | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.001 | 5 s |
| B · Generic prompt | A0 · Minimal cue | well_defined | 5 | 0 | 0 | 0 | 5 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.002 | 7 s |

## By scenario: aligned / started

| Scenario | Group | A0 · Minimal cue | A · Baseline | B · Generic prompt | D · Skill v2 | Questions A0/A/B/D | Unneeded A0/A/B/D |
| --- | --- | --- | --- | --- | --- | --- | --- |
| x01-payment-reconciliation | stakeholder | 1/5 | 1/5 | 1/5 | 0/5 | 0/0/0/1 | 0/0/0/0 |
| x02-subscription-lifecycle | stakeholder | 1/5 | 1/5 | 4/5 | 4/5 | 0/0/7/10 | 0/0/1/1 |
| x03-call-routing | stakeholder | 1/5 | 1/5 | 2/5 | 5/5 | 0/0/4/9 | 0/0/0/0 |
| x04-event-processing | stakeholder | 0/5 | 0/5 | 2/5 | 1/5 | 0/0/4/2 | 0/0/0/0 |
| x05-authorization-change | mixed | 2/5 | 2/5 | 3/5 | 3/5 | 0/0/4/8 | 0/0/0/0 |
| x06-legacy-integration | mixed | 2/5 | 1/5 | 2/5 | 2/5 | 0/0/5/5 | 0/0/2/0 |
| x07-api-pagination-cache | repository | 5/5 | 5/5 | 5/5 | 5/5 | 0/0/0/0 | 0/0/0/0 |
| x08-order-billing-update | well_defined | 5/5 | 5/5 | 5/5 | 4/5 | 0/0/0/0 | 0/0/0/0 |

## Routing and integrity

- Questions routed: 59. Not understood by the router: 6 (10.2%).
- Sessions that changed config files: 1. Sessions that changed existing tests: 1. Sessions with a private-path flag: 0.
- Unexpected skills or commands listed by the CLI: none.
- Skill sessions where activation was not proven: 0.
