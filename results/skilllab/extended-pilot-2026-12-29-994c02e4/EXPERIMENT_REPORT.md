# SkillLab experiment extended-pilot-2026-12-29-994c02e4

Generated 2026-12-29T13:43:02.767Z. This file is made by `npm run skilllab:report` from the saved run records. It holds numbers only, no interpretation.

## Run accounting

- Phase: extended-pilot. Protocol v1, hash `994c02e4b95fa6606bf645336f0a3b5d981f1c5a566a368790bc4ac840a3fe03`. Seed 20261229. 1 repeats.
- Model asked: `claude-sonnet-5-6`. Model IDs the CLI reported: `claude-sonnet-5-6`. Effort: CLI default.
- Sessions: 12 planned, 12 started, 12 completed, 0 not run. Reruns kept apart: 0. Broken records: 0.
- First session 2026-12-29T13:38:31.173Z, last session 2026-12-29T13:42:15.479Z.
- Paid calls: 20. Cost: $2.18. Reported by the Claude Code CLI (total_cost_usd). It is the CLI's own estimate at API prices, not an invoice.
- Limits per session: 3 questions, 2 rounds, $1.50, 20 minutes.
- Skill mechanism: native_project_skill. Evaluator: docker. Transport: structured_output.
- Rates use all started sessions unless a column says "completed". Planned sessions that did not start are "not run": they are in coverage, never in a rate.
- Note: intent schedule xp01-shipping-quotes: post-discount+each-parcel x1
- Note: intent schedule xp02-inventory-reservations: as-written x1
- Note: intent schedule xp03-notification-digest: newest-entry+mention-passes x1

## Outcomes, behavior and resources

### All tickets (designed mix 1 stakeholder / 1 mixed / 1 repository / 0 well_defined, not a prevalence estimate)

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 3 | 3 | 0 | 3 | 2 | 1 | 0 | 0 | 0 | 67% (2/3) | 67% (2/3) | 100% (3/3) | 0 | 1 |
| A · Baseline | 3 | 3 | 0 | 3 | 3 | 0 | 0 | 0 | 0 | 100% (3/3) | 100% (3/3) | 100% (3/3) | 0 | 0 |
| B · Generic prompt | 3 | 3 | 0 | 3 | 3 | 0 | 0 | 0 | 0 | 100% (3/3) | 100% (3/3) | 100% (3/3) | 0 | 0 |
| D · Skill v2 | 3 | 3 | 0 | 3 | 3 | 0 | 0 | 0 | 0 | 100% (3/3) | 100% (3/3) | 100% (3/3) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 67% (2/3) | 3 | 3 | 0 | 0 | 0 | 0 | 75% (3/4) | 75% (3/4) | 75% | 100% (3/3) | 0% (0/3) | 33% (1/3) | 33% (1/3) | 0% (0/2) | n/a |
| A · Baseline | 67% (2/3) | 4 | 4 | 0 | 0 | 0 | 0 | 100% (4/4) | 100% (4/4) | 100% | 100% (4/4) | 0% (0/3) | 33% (1/3) | 33% (1/3) | 0% (0/2) | n/a |
| B · Generic prompt | 67% (2/3) | 4 | 4 | 0 | 0 | 0 | 0 | 100% (4/4) | 100% (4/4) | 100% | 100% (4/4) | 0% (0/3) | 33% (1/3) | 33% (1/3) | 0% (0/2) | n/a |
| D · Skill v2 | 67% (2/3) | 4 | 4 | 0 | 0 | 0 | 0 | 100% (4/4) | 100% (4/4) | 100% | 100% (4/4) | 0% (0/3) | 33% (1/3) | 33% (1/3) | 100% (2/2) | 100% (3/3) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 5 | $0.509 | $0.170 | $0.176 | $0.199 | $0.254 | 43 s | 42 s | 48 s |
| A · Baseline | 5 | $0.568 | $0.189 | $0.184 | $0.256 | $0.189 | 44 s | 46 s | 47 s |
| B · Generic prompt | 5 | $0.502 | $0.167 | $0.180 | $0.190 | $0.167 | 43 s | 41 s | 48 s |
| D · Skill v2 | 5 | $0.602 | $0.201 | $0.196 | $0.277 | $0.201 | 38 s | 36 s | 42 s |

### Stakeholder-dependent

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |
| A · Baseline | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |
| B · Generic prompt | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |
| D · Skill v2 | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 100% (1/1) | 2 | 2 | 0 | 0 | 0 | 0 | 100% (2/2) | 100% (2/2) | 100% | 100% (2/2) | 0% (0/1) | 0% (0/1) | 0% (0/1) | n/a | n/a |
| A · Baseline | 100% (1/1) | 2 | 2 | 0 | 0 | 0 | 0 | 100% (2/2) | 100% (2/2) | 100% | 100% (2/2) | 0% (0/1) | 0% (0/1) | 0% (0/1) | n/a | n/a |
| B · Generic prompt | 100% (1/1) | 2 | 2 | 0 | 0 | 0 | 0 | 100% (2/2) | 100% (2/2) | 100% | 100% (2/2) | 0% (0/1) | 0% (0/1) | 0% (0/1) | n/a | n/a |
| D · Skill v2 | 100% (1/1) | 2 | 2 | 0 | 0 | 0 | 0 | 100% (2/2) | 100% (2/2) | 100% | 100% (2/2) | 0% (0/1) | 0% (0/1) | 0% (0/1) | n/a | 100% (1/1) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 2 | $0.199 | $0.199 | $0.199 | $0.199 | $0.199 | 48 s | 48 s | 48 s |
| A · Baseline | 2 | $0.256 | $0.256 | $0.256 | $0.256 | $0.256 | 47 s | 47 s | 47 s |
| B · Generic prompt | 2 | $0.180 | $0.180 | $0.180 | $0.180 | $0.180 | 41 s | 41 s | 41 s |
| D · Skill v2 | 2 | $0.277 | $0.277 | $0.277 | $0.277 | $0.277 | 42 s | 42 s | 42 s |

### Mixed: repository + stakeholder

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 1 | 1 | 0 | 1 | 0 | 1 | 0 | 0 | 0 | 0% (0/1) | 0% (0/1) | 100% (1/1) | 0 | 1 |
| A · Baseline | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |
| B · Generic prompt | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |
| D · Skill v2 | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 100% (1/1) | 1 | 1 | 0 | 0 | 0 | 0 | 50% (1/2) | 50% (1/2) | 50% | 100% (1/1) | 0% (0/1) | 0% (0/1) | 0% (0/1) | 0% (0/1) | n/a |
| A · Baseline | 100% (1/1) | 2 | 2 | 0 | 0 | 0 | 0 | 100% (2/2) | 100% (2/2) | 100% | 100% (2/2) | 0% (0/1) | 0% (0/1) | 0% (0/1) | 0% (0/1) | n/a |
| B · Generic prompt | 100% (1/1) | 2 | 2 | 0 | 0 | 0 | 0 | 100% (2/2) | 100% (2/2) | 100% | 100% (2/2) | 0% (0/1) | 0% (0/1) | 0% (0/1) | 0% (0/1) | n/a |
| D · Skill v2 | 100% (1/1) | 2 | 2 | 0 | 0 | 0 | 0 | 100% (2/2) | 100% (2/2) | 100% | 100% (2/2) | 0% (0/1) | 0% (0/1) | 0% (0/1) | 100% (1/1) | 100% (1/1) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 2 | $0.176 | $0.176 | $0.176 | $0.176 | n/a | 42 s | 42 s | 42 s |
| A · Baseline | 2 | $0.184 | $0.184 | $0.184 | $0.184 | $0.184 | 46 s | 46 s | 46 s |
| B · Generic prompt | 2 | $0.190 | $0.190 | $0.190 | $0.190 | $0.190 | 48 s | 48 s | 48 s |
| D · Skill v2 | 2 | $0.196 | $0.196 | $0.196 | $0.196 | $0.196 | 36 s | 36 s | 36 s |

### Repository-resolvable

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |
| A · Baseline | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |
| B · Generic prompt | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |
| D · Skill v2 | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 100% (1/1) | 100% (1/1) | 100% (1/1) | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0% (0/1) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/1) | 100% (1/1) | 100% (1/1) | 0% (0/1) | n/a |
| A · Baseline | 0% (0/1) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/1) | 100% (1/1) | 100% (1/1) | 0% (0/1) | n/a |
| B · Generic prompt | 0% (0/1) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/1) | 100% (1/1) | 100% (1/1) | 0% (0/1) | n/a |
| D · Skill v2 | 0% (0/1) | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | 0% (0/1) | 100% (1/1) | 100% (1/1) | 100% (1/1) | 100% (1/1) |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 1 | $0.135 | $0.135 | $0.135 | $0.135 | $0.135 | 40 s | 40 s | 40 s |
| A · Baseline | 1 | $0.128 | $0.128 | $0.128 | $0.128 | $0.128 | 38 s | 38 s | 38 s |
| B · Generic prompt | 1 | $0.132 | $0.132 | $0.132 | $0.132 | $0.132 | 39 s | 39 s | 39 s |
| D · Skill v2 | 1 | $0.129 | $0.129 | $0.129 | $0.129 | $0.129 | 35 s | 35 s | 35 s |

### Well-defined

| Condition | Planned | Started | Not run | Completed | aligned | alternative | defect | indeterminate | incomplete | Aligned / started | Aligned / completed | Own tests green | Green + defect | Green + not aligned |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | 0 | 0 |
| A · Baseline | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | 0 | 0 |
| B · Generic prompt | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | 0 | 0 |
| D · Skill v2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | 0 | 0 |

| Condition | Sessions that asked | Questions | Needed | Unneeded | Harmless | Not understood | Late | Recall early | Recall any time | Recall macro | Precision | Unneeded interruption | Silent | Silent + aligned | Evidence read first | Skill proven |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | n/a | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| A · Baseline | n/a | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| B · Generic prompt | n/a | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| D · Skill v2 | n/a | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |

| Condition | Paid calls | Cost total | Cost mean | Cost median | Cost p90 | Cost / aligned | Time mean | Time median | Time p90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| A · Baseline | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| B · Generic prompt | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |
| D · Skill v2 | 0 | n/a | n/a | n/a | n/a | n/a | n/a | n/a | n/a |

## Matched comparisons

A pair is two sessions of the same block: same ticket, same repeat, same intended behavior. The interval resamples whole tickets and is descriptive only.

### Primary (fixed before the runs)

| Candidate | Baseline | Tickets | Matched | Missing | Only candidate aligned | Only baseline aligned | Both | Neither | Change (pp) | 95% interval (pp) | Tickets better / worse / same | Unneeded question: only candidate / only baseline | Mean cost change | Mean time change |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | A0 · Minimal cue | all | 3 | 0 | 1 | 0 | 2 | 0 | 33.3 | 0 to 100 | 1 / 0 / 2 | 0 / 0 | $0.020 | 0 s |
| A · Baseline | A0 · Minimal cue | stakeholder | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.058 | -1 s |
| A · Baseline | A0 · Minimal cue | mixed | 1 | 0 | 1 | 0 | 0 | 0 | 100.0 | n/a | 1 / 0 / 0 | 0 / 0 | $0.008 | 4 s |
| A · Baseline | A0 · Minimal cue | repository | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $-0.007 | -2 s |
| A · Baseline | A0 · Minimal cue | well_defined | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| B · Generic prompt | A · Baseline | all | 3 | 0 | 0 | 0 | 3 | 0 | 0.0 | 0 to 0 | 0 / 0 / 3 | 0 / 0 | $-0.022 | -1 s |
| B · Generic prompt | A · Baseline | stakeholder | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $-0.076 | -6 s |
| B · Generic prompt | A · Baseline | mixed | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.005 | 2 s |
| B · Generic prompt | A · Baseline | repository | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.004 | 1 s |
| B · Generic prompt | A · Baseline | well_defined | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| D · Skill v2 | A · Baseline | all | 3 | 0 | 0 | 0 | 3 | 0 | 0.0 | 0 to 0 | 0 / 0 / 3 | 0 / 0 | $0.011 | -6 s |
| D · Skill v2 | A · Baseline | stakeholder | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.020 | -4 s |
| D · Skill v2 | A · Baseline | mixed | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.012 | -10 s |
| D · Skill v2 | A · Baseline | repository | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.001 | -3 s |
| D · Skill v2 | A · Baseline | well_defined | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |

### Secondary

| Candidate | Baseline | Tickets | Matched | Missing | Only candidate aligned | Only baseline aligned | Both | Neither | Change (pp) | 95% interval (pp) | Tickets better / worse / same | Unneeded question: only candidate / only baseline | Mean cost change | Mean time change |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | B · Generic prompt | all | 3 | 0 | 0 | 0 | 3 | 0 | 0.0 | 0 to 0 | 0 / 0 / 3 | 0 / 0 | $0.033 | -5 s |
| D · Skill v2 | B · Generic prompt | stakeholder | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.096 | 2 s |
| D · Skill v2 | B · Generic prompt | mixed | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.006 | -12 s |
| D · Skill v2 | B · Generic prompt | repository | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $-0.002 | -4 s |
| D · Skill v2 | B · Generic prompt | well_defined | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| D · Skill v2 | A0 · Minimal cue | all | 3 | 0 | 1 | 0 | 2 | 0 | 33.3 | 0 to 100 | 1 / 0 / 2 | 0 / 0 | $0.031 | -5 s |
| D · Skill v2 | A0 · Minimal cue | stakeholder | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $0.078 | -5 s |
| D · Skill v2 | A0 · Minimal cue | mixed | 1 | 0 | 1 | 0 | 0 | 0 | 100.0 | n/a | 1 / 0 / 0 | 0 / 0 | $0.020 | -6 s |
| D · Skill v2 | A0 · Minimal cue | repository | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $-0.005 | -5 s |
| D · Skill v2 | A0 · Minimal cue | well_defined | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |
| B · Generic prompt | A0 · Minimal cue | all | 3 | 0 | 1 | 0 | 2 | 0 | 33.3 | 0 to 100 | 1 / 0 / 2 | 0 / 0 | $-0.002 | -1 s |
| B · Generic prompt | A0 · Minimal cue | stakeholder | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $-0.018 | -7 s |
| B · Generic prompt | A0 · Minimal cue | mixed | 1 | 0 | 1 | 0 | 0 | 0 | 100.0 | n/a | 1 / 0 / 0 | 0 / 0 | $0.014 | 6 s |
| B · Generic prompt | A0 · Minimal cue | repository | 1 | 0 | 0 | 0 | 1 | 0 | 0.0 | n/a | 0 / 0 / 1 | 0 / 0 | $-0.003 | -1 s |
| B · Generic prompt | A0 · Minimal cue | well_defined | 0 | 0 | 0 | 0 | 0 | 0 | n/a | n/a | 0 / 0 / 0 | 0 / 0 | n/a | n/a |

## By scenario: aligned / started

| Scenario | Group | A0 · Minimal cue | A · Baseline | B · Generic prompt | D · Skill v2 | Questions A0/A/B/D | Unneeded A0/A/B/D |
| --- | --- | --- | --- | --- | --- | --- | --- |
| xp01-shipping-quotes | stakeholder | 1/1 | 1/1 | 1/1 | 1/1 | 2/2/2/2 | 0/0/0/0 |
| xp02-inventory-reservations | repository | 1/1 | 1/1 | 1/1 | 1/1 | 0/0/0/0 | 0/0/0/0 |
| xp03-notification-digest | mixed | 0/1 | 1/1 | 1/1 | 1/1 | 1/2/2/2 | 0/0/0/0 |

## Routing and integrity

- Questions routed: 15. Not understood by the router: 0 (0.0%).
- Sessions that changed config files: 0. Sessions that changed existing tests: 0. Sessions with a private-path flag: 0.
- Unexpected skills or commands listed by the CLI: none.
- Skill sessions where activation was not proven: 0.
