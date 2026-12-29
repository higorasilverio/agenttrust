# SkillLab experiment extended-main-2026-12-29-51af33f2

Generated 2026-12-29T17:14:27.058Z. This file is made by `npm run skilllab:report` from the saved run records. It holds numbers only, no interpretation.

## Run accounting

- Phase: extended-main. Protocol v1, hash `51af33f2e8e3658bc53603d1a7ca68776164ddc1b75ec62ed78e1a4fa33657e2`. Seed 20261229. 5 repeats.
- Model asked: `claude-sonnet-5-6`. Model IDs the CLI reported: `claude-sonnet-5-6`. Effort: CLI default.
- Sessions: 40 planned, 40 started, 39 completed, 0 not run. Reruns kept apart: 3. Broken records: 0.
- First session 2026-12-29T15:58:21.308Z, last session 2026-12-29T16:15:21.765Z.
- Paid calls: 71. Cost: $8.96. Reported by the Claude Code CLI (total_cost_usd). It is the CLI's own estimate at API prices, not an invoice.
- Limits per session: 3 questions, 2 rounds, $1.50, 20 minutes.
- Skill mechanism: native_auto_trigger. Evaluator: docker. Transport: structured_output.
- Rates use all started sessions unless a column says "completed". Planned sessions that did not start are "not run": they are in coverage, never in a rate.
- Note: Skill self-trigger test. Same tickets, seed, model and limits as extended-main-2026-12-29-800e6dd6. Only skill_v2, prompt equal to the baseline prompt, skill installed but not called. Reported apart, never pooled.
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
| D · Skill v2 | 40 | 40 | 0 | 39 | 35 | 3 | 1 | 0 | 1 | 88% (35/40) | 90% (35/39) | 98% (39/40) | 0 | 3 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 75% (30/40) | 66 | 53 | 3 | 1 | 9 | 0 | 92% (60/65) | 92% (60/65) | 94% | 80% (53/66) | 8% (3/40) | 25% (10/40) | 25% (10/40) | 33% (5/15) | 88% (35/40) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 71 | $8.96 | $0.224 | $0.224 | $0.277 | $0.256 | 53 s | 51 s | 65 s |

### Stakeholder-dependent

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 20 | 20 | 0 | 20 | 16 | 3 | 1 | 0 | 0 | 80% (16/20) | 80% (16/20) | 95% (19/20) | 0 | 3 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 100% (20/20) | 44 | 33 | 1 | 1 | 9 | 0 | 89% (40/45) | 89% (40/45) | 92% | 75% (33/44) | 5% (1/20) | 0% (0/20) | 0% (0/20) | n/a | 100% (20/20) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 40 | $4.80 | $0.240 | $0.232 | $0.277 | $0.300 | 54 s | 50 s | 69 s |

### Mixed: repository + stakeholder

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 10 | 10 | 0 | 9 | 9 | 0 | 0 | 0 | 1 | 90% (9/10) | 100% (9/9) | 100% (10/10) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 100% (10/10) | 22 | 20 | 2 | 0 | 0 | 0 | 100% (20/20) | 100% (20/20) | 100% | 91% (20/22) | 20% (2/10) | 0% (0/10) | 0% (0/10) | 0% (0/10) | 100% (10/10) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 21 | $2.42 | $0.242 | $0.221 | $0.297 | $0.269 | 55 s | 52 s | 64 s |

### Repository-resolvable

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 5 | 5 | 0 | 5 | 5 | 0 | 0 | 0 | 0 | 100% (5/5) | 100% (5/5) | 100% (5/5) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 0% (0/5) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/5) | 100% (5/5) | 100% (5/5) | 100% (5/5) | 40% (2/5) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 5 | $0.719 | $0.144 | $0.147 | $0.148 | $0.144 | 38 s | 39 s | 40 s |

### Well-defined

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 5 | 5 | 0 | 5 | 5 | 0 | 0 | 0 | 0 | 100% (5/5) | 100% (5/5) | 100% (5/5) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 0% (0/5) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/5) | 100% (5/5) | 100% (5/5) | n/a | 60% (3/5) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 5 | $1.02 | $0.203 | $0.204 | $0.211 | $0.203 | 57 s | 59 s | 60 s |

## Matched comparisons

A pair is two sessions of the same block: same ticket, same repeat, same intended behavior. The interval resamples whole tickets and is descriptive only.

### Primary (fixed before the runs)

| Candidate | Baseline | Tickets | Matched | Missing | Only candidate aligned | Only baseline aligned | Both | Neither | Change (pp) | 95% interval (pp) | Tickets better / worse / same | Unneeded question: only candidate / only baseline | Mean cost change | Mean time change |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

### Secondary

| Candidate | Baseline | Tickets | Matched | Missing | Only candidate aligned | Only baseline aligned | Both | Neither | Change (pp) | 95% interval (pp) | Tickets better / worse / same | Unneeded question: only candidate / only baseline | Mean cost change | Mean time change |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |

## By scenario: aligned / started

| Scenario | Group | D · Skill v2 | Questions D | Unneeded D |
| --- | --- | --- | --- | --- |
| x01-payment-reconciliation | stakeholder | 5/5 | 8 | 0 |
| x02-subscription-lifecycle | stakeholder | 4/5 | 13 | 0 |
| x03-call-routing | stakeholder | 5/5 | 11 | 0 |
| x04-event-processing | stakeholder | 2/5 | 12 | 1 |
| x05-authorization-change | mixed | 5/5 | 10 | 0 |
| x06-legacy-integration | mixed | 4/5 | 12 | 2 |
| x07-api-pagination-cache | repository | 5/5 | 0 | 0 |
| x08-order-billing-update | well_defined | 5/5 | 0 | 0 |

## Routing and integrity

- Questions routed: 66. Not understood by the router: 9 (13.6%).
- Sessions that changed config files: 1. Sessions that changed existing tests: 1. Sessions with a private-path flag: 0.
- Unexpected skills or commands listed by the CLI: none.
- Skill sessions where activation was not proven: 5 (x07-api-pagination-cache__r1__skill_v2, x07-api-pagination-cache__r3__skill_v2, x07-api-pagination-cache__r4__skill_v2, x08-order-billing-update__r4__skill_v2, x08-order-billing-update__r5__skill_v2).
