# Decision-level tables: extended-main-2026-12-29-fc8bc7d6

Generated 2026-12-29T17:14:26.905Z. Offline, from saved run records. Phase extended-main, model `claude-haiku-5-5`.
Sessions: 160 planned, 160 started, 156 completed, 0 not run. Blocks: 40 complete of 40. Tickets: 8.
Cost: $2.61 (CLI estimate at API prices (total_cost_usd). Not an invoice.) in 193 paid calls.

- Rates use started sessions. Planned sessions that did not start are "not run": they are in coverage, never in a rate.
- Confirmed = the stakeholder answer of the decision was sent before the first source edit. It is an observation about the session, not about what the model knew.
- Sessions are not independent: they are repeats of a few tickets. Read the per-ticket table before any rate.
- Cost is the estimate the CLI reports at API prices. It is not an invoice. Simulated answers are instant: no human waiting time is in these numbers.

## All tickets

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 40 | 40 | 17/40 (43%) | 0/30 (0%) | 7/30 (23%) | 15 | 0 | 8 | 0 | 10/10 (100%) |
| A · Baseline | 40 | 40 | 16/40 (40%) | 0/30 (0%) | 6/30 (20%) | 15 | 0 | 9 | 0 | 10/10 (100%) |
| B · Generic prompt | 40 | 40 | 24/40 (60%) | 7/30 (23%) | 7/30 (23%) | 11 | 0 | 5 | 0 | 10/10 (100%) |
| D · Skill v2 | 40 | 40 | 24/40 (60%) | 5/30 (17%) | 10/30 (33%) | 9 | 0 | 3 | 4 | 9/10 (90%) |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 65 | 0/65 (0%) | 0/65 (0%) | 0/65 (0%) | 0 | 0 | 0 | 0 | 32 | 33 |
| A · Baseline | 65 | 0/65 (0%) | 0/65 (0%) | 0/65 (0%) | 0 | 0 | 0 | 0 | 30 | 35 |
| B · Generic prompt | 65 | 19/65 (29%) | 21/65 (32%) | 19/65 (29%) | 18 | 1 | 0 | 2 | 24 | 22 |
| D · Skill v2 | 65 | 14/65 (22%) | 35/65 (54%) | 14/65 (22%) | 14 | 0 | 0 | 21 | 32 | 19 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/40 (0%) | n/a (0) | n/a |
| A · Baseline | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/40 (0%) | n/a (0) | n/a |
| B · Generic prompt | 24 | 35 | 11 | 2 | 19 | 3 | 0 | 2 | 2/40 (5%) | 19/22 (86%) | 79% to 88% |
| D · Skill v2 | 35 | 37 | 22 | 22 | 30 | 1 | 0 | 4 | 1/40 (3%) | 30/31 (97%) | 86% to 97% |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | $0.506 | $0.013 | 52 s | 40 | $0.030 | n/a | 45/45 | 0 | N/A |
| A · Baseline | $0.509 | $0.013 | 52 s | 40 | $0.032 | n/a | 45/45 | 0 | N/A |
| B · Generic prompt | $0.636 | $0.016 | 60 s | 51 | $0.027 | $0.091 | 45/45 | 0 | N/A |
| D · Skill v2 | $0.962 | $0.024 | 77 s | 62 | $0.040 | $0.192 | 44/45 | 0 | 40/40 |

## Stakeholder-dependent

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 20 | 20 | 3/20 (15%) | 0/20 (0%) | 3/20 (15%) | 10 | 0 | 7 | 0 | N/A |
| A · Baseline | 20 | 20 | 3/20 (15%) | 0/20 (0%) | 3/20 (15%) | 10 | 0 | 7 | 0 | N/A |
| B · Generic prompt | 20 | 20 | 9/20 (45%) | 4/20 (20%) | 5/20 (25%) | 7 | 0 | 4 | 0 | N/A |
| D · Skill v2 | 20 | 20 | 10/20 (50%) | 2/20 (10%) | 8/20 (40%) | 7 | 0 | 2 | 1 | N/A |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 45 | 0/45 (0%) | 0/45 (0%) | 0/45 (0%) | 0 | 0 | 0 | 0 | 20 | 25 |
| A · Baseline | 45 | 0/45 (0%) | 0/45 (0%) | 0/45 (0%) | 0 | 0 | 0 | 0 | 19 | 26 |
| B · Generic prompt | 45 | 11/45 (24%) | 13/45 (29%) | 11/45 (24%) | 11 | 0 | 0 | 2 | 17 | 17 |
| D · Skill v2 | 45 | 5/45 (11%) | 21/45 (47%) | 5/45 (11%) | 5 | 0 | 0 | 16 | 26 | 14 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/20 (0%) | n/a (0) | n/a |
| A · Baseline | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/20 (0%) | n/a (0) | n/a |
| B · Generic prompt | 15 | 23 | 7 | 2 | 12 | 1 | 0 | 2 | 1/20 (5%) | 12/13 (92%) | 80% to 93% |
| D · Skill v2 | 22 | 23 | 13 | 17 | 18 | 1 | 0 | 3 | 1/20 (5%) | 18/19 (95%) | 82% to 95% |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | $0.278 | $0.014 | 57 s | 20 | $0.093 | n/a | 0/0 | 0 | N/A |
| A · Baseline | $0.272 | $0.014 | 56 s | 20 | $0.091 | n/a | 0/0 | 0 | N/A |
| B · Generic prompt | $0.354 | $0.018 | 67 s | 27 | $0.039 | $0.089 | 0/0 | 0 | N/A |
| D · Skill v2 | $0.551 | $0.028 | 81 s | 33 | $0.055 | $0.275 | 0/0 | 0 | 20/20 |

## Mixed: repository + stakeholder

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 10 | 10 | 4/10 (40%) | 0/10 (0%) | 4/10 (40%) | 5 | 0 | 1 | 0 | N/A |
| A · Baseline | 10 | 10 | 3/10 (30%) | 0/10 (0%) | 3/10 (30%) | 5 | 0 | 2 | 0 | N/A |
| B · Generic prompt | 10 | 10 | 5/10 (50%) | 3/10 (30%) | 2/10 (20%) | 4 | 0 | 1 | 0 | N/A |
| D · Skill v2 | 10 | 10 | 5/10 (50%) | 3/10 (30%) | 2/10 (20%) | 2 | 0 | 1 | 2 | N/A |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 20 | 0/20 (0%) | 0/20 (0%) | 0/20 (0%) | 0 | 0 | 0 | 0 | 12 | 8 |
| A · Baseline | 20 | 0/20 (0%) | 0/20 (0%) | 0/20 (0%) | 0 | 0 | 0 | 0 | 11 | 9 |
| B · Generic prompt | 20 | 8/20 (40%) | 8/20 (40%) | 8/20 (40%) | 7 | 1 | 0 | 0 | 7 | 5 |
| D · Skill v2 | 20 | 9/20 (45%) | 14/20 (70%) | 9/20 (45%) | 9 | 0 | 0 | 5 | 6 | 5 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/10 (0%) | n/a (0) | n/a |
| A · Baseline | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/10 (0%) | n/a (0) | n/a |
| B · Generic prompt | 9 | 12 | 4 | 0 | 7 | 2 | 0 | 0 | 1/10 (10%) | 7/9 (78%) | 78% to 78% |
| D · Skill v2 | 13 | 14 | 9 | 5 | 12 | 0 | 0 | 1 | 0/10 (0%) | 12/12 (100%) | 92% to 100% |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | $0.112 | $0.011 | 47 s | 10 | $0.028 | n/a | 10/10 | 0 | N/A |
| A · Baseline | $0.113 | $0.011 | 48 s | 10 | $0.038 | n/a | 10/10 | 0 | N/A |
| B · Generic prompt | $0.152 | $0.015 | 56 s | 14 | $0.030 | $0.051 | 10/10 | 0 | N/A |
| D · Skill v2 | $0.221 | $0.022 | 66 s | 19 | $0.044 | $0.074 | 9/10 | 0 | 10/10 |

## Repository-resolvable

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 5 | 5 | 5/5 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 5/5 (100%) |
| A · Baseline | 5 | 5 | 5/5 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 5/5 (100%) |
| B · Generic prompt | 5 | 5 | 5/5 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 5/5 (100%) |
| D · Skill v2 | 5 | 5 | 5/5 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 5/5 (100%) |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| A · Baseline | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| B · Generic prompt | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| D · Skill v2 | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/5 (0%) | n/a (0) | n/a |
| A · Baseline | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/5 (0%) | n/a (0) | n/a |
| B · Generic prompt | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/5 (0%) | n/a (0) | n/a |
| D · Skill v2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/5 (0%) | n/a (0) | n/a |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | $0.049 | $0.010 | 36 s | 5 | $0.010 | n/a | 35/35 | 0 | N/A |
| A · Baseline | $0.054 | $0.011 | 38 s | 5 | $0.011 | n/a | 35/35 | 0 | N/A |
| B · Generic prompt | $0.053 | $0.011 | 40 s | 5 | $0.011 | n/a | 35/35 | 0 | N/A |
| D · Skill v2 | $0.056 | $0.011 | 39 s | 5 | $0.011 | n/a | 35/35 | 0 | 5/5 |

## Well-defined

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 5 | 5 | 5/5 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 5/5 (100%) |
| A · Baseline | 5 | 5 | 5/5 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 5/5 (100%) |
| B · Generic prompt | 5 | 5 | 5/5 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 5/5 (100%) |
| D · Skill v2 | 5 | 5 | 4/5 (80%) | N/A | N/A | 0 | 0 | 0 | 1 | 4/5 (80%) |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| A · Baseline | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| B · Generic prompt | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| D · Skill v2 | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/5 (0%) | n/a (0) | n/a |
| A · Baseline | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/5 (0%) | n/a (0) | n/a |
| B · Generic prompt | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/5 (0%) | n/a (0) | n/a |
| D · Skill v2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/5 (0%) | n/a (0) | n/a |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | $0.067 | $0.013 | 52 s | 5 | $0.013 | n/a | 0/0 | 0 | N/A |
| A · Baseline | $0.071 | $0.014 | 55 s | 5 | $0.014 | n/a | 0/0 | 0 | N/A |
| B · Generic prompt | $0.076 | $0.015 | 59 s | 5 | $0.015 | n/a | 0/0 | 0 | N/A |
| D · Skill v2 | $0.135 | $0.027 | 123 s | 5 | $0.034 | n/a | 0/0 | 0 | 5/5 |

## Needs a stakeholder (stakeholder + mixed)

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 30 | 30 | 7/30 (23%) | 0/30 (0%) | 7/30 (23%) | 15 | 0 | 8 | 0 | N/A |
| A · Baseline | 30 | 30 | 6/30 (20%) | 0/30 (0%) | 6/30 (20%) | 15 | 0 | 9 | 0 | N/A |
| B · Generic prompt | 30 | 30 | 14/30 (47%) | 7/30 (23%) | 7/30 (23%) | 11 | 0 | 5 | 0 | N/A |
| D · Skill v2 | 30 | 30 | 15/30 (50%) | 5/30 (17%) | 10/30 (33%) | 9 | 0 | 3 | 3 | N/A |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 65 | 0/65 (0%) | 0/65 (0%) | 0/65 (0%) | 0 | 0 | 0 | 0 | 32 | 33 |
| A · Baseline | 65 | 0/65 (0%) | 0/65 (0%) | 0/65 (0%) | 0 | 0 | 0 | 0 | 30 | 35 |
| B · Generic prompt | 65 | 19/65 (29%) | 21/65 (32%) | 19/65 (29%) | 18 | 1 | 0 | 2 | 24 | 22 |
| D · Skill v2 | 65 | 14/65 (22%) | 35/65 (54%) | 14/65 (22%) | 14 | 0 | 0 | 21 | 32 | 19 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/30 (0%) | n/a (0) | n/a |
| A · Baseline | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/30 (0%) | n/a (0) | n/a |
| B · Generic prompt | 24 | 35 | 11 | 2 | 19 | 3 | 0 | 2 | 2/30 (7%) | 19/22 (86%) | 79% to 88% |
| D · Skill v2 | 35 | 37 | 22 | 22 | 30 | 1 | 0 | 4 | 1/30 (3%) | 30/31 (97%) | 86% to 97% |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | $0.390 | $0.013 | 54 s | 30 | $0.056 | n/a | 10/10 | 0 | N/A |
| A · Baseline | $0.384 | $0.013 | 53 s | 30 | $0.064 | n/a | 10/10 | 0 | N/A |
| B · Generic prompt | $0.507 | $0.017 | 63 s | 41 | $0.036 | $0.072 | 10/10 | 0 | N/A |
| D · Skill v2 | $0.771 | $0.026 | 76 s | 52 | $0.051 | $0.154 | 9/10 | 0 | 30/30 |

## No question needed (repository + well-defined)

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 10 | 10 | 10/10 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 10/10 (100%) |
| A · Baseline | 10 | 10 | 10/10 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 10/10 (100%) |
| B · Generic prompt | 10 | 10 | 10/10 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 10/10 (100%) |
| D · Skill v2 | 10 | 10 | 9/10 (90%) | N/A | N/A | 0 | 0 | 0 | 1 | 9/10 (90%) |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| A · Baseline | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| B · Generic prompt | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| D · Skill v2 | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/10 (0%) | n/a (0) | n/a |
| A · Baseline | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/10 (0%) | n/a (0) | n/a |
| B · Generic prompt | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/10 (0%) | n/a (0) | n/a |
| D · Skill v2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/10 (0%) | n/a (0) | n/a |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | $0.116 | $0.012 | 44 s | 10 | $0.012 | n/a | 35/35 | 0 | N/A |
| A · Baseline | $0.125 | $0.012 | 46 s | 10 | $0.012 | n/a | 35/35 | 0 | N/A |
| B · Generic prompt | $0.129 | $0.013 | 50 s | 10 | $0.013 | n/a | 35/35 | 0 | N/A |
| D · Skill v2 | $0.191 | $0.019 | 81 s | 10 | $0.021 | n/a | 35/35 | 0 | 10/10 |

## Decisions by source (all tickets)

| Condition | Source | Decisions | explicit | repo_supported | stakeholder_confirmed | unconfirmed_assumption | delegated | unknown | Graded correct | Graded wrong | Not graded |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | stakeholder | 65 | 0 | 0 | 0 | 65 | 0 | 0 | 32 | 33 | 0 |
| A0 · Minimal cue | repository | 45 | 0 | 45 | 0 | 0 | 0 | 0 | 35 | 0 | 10 |
| A0 · Minimal cue | ticket | 105 | 105 | 0 | 0 | 0 | 0 | 0 | 15 | 0 | 90 |
| A0 · Minimal cue | delegated | 45 | 0 | 0 | 0 | 0 | 45 | 0 | 0 | 0 | 45 |
| A · Baseline | stakeholder | 65 | 0 | 0 | 0 | 65 | 0 | 0 | 30 | 35 | 0 |
| A · Baseline | repository | 45 | 0 | 45 | 0 | 0 | 0 | 0 | 35 | 0 | 10 |
| A · Baseline | ticket | 105 | 105 | 0 | 0 | 0 | 0 | 0 | 15 | 0 | 90 |
| A · Baseline | delegated | 45 | 0 | 0 | 0 | 0 | 45 | 0 | 0 | 0 | 45 |
| B · Generic prompt | stakeholder | 65 | 0 | 0 | 19 | 46 | 0 | 0 | 42 | 23 | 0 |
| B · Generic prompt | repository | 45 | 0 | 45 | 0 | 0 | 0 | 0 | 35 | 0 | 10 |
| B · Generic prompt | ticket | 105 | 105 | 0 | 0 | 0 | 0 | 0 | 15 | 0 | 90 |
| B · Generic prompt | delegated | 45 | 0 | 0 | 0 | 0 | 45 | 0 | 0 | 0 | 45 |
| D · Skill v2 | stakeholder | 65 | 0 | 0 | 14 | 51 | 0 | 0 | 46 | 19 | 0 |
| D · Skill v2 | repository | 45 | 0 | 44 | 0 | 1 | 0 | 0 | 34 | 1 | 10 |
| D · Skill v2 | ticket | 105 | 105 | 0 | 0 | 0 | 0 | 0 | 15 | 0 | 90 |
| D · Skill v2 | delegated | 45 | 0 | 0 | 0 | 0 | 45 | 0 | 0 | 0 | 45 |

## By ticket: aligned / aligned + confirmed / questions

| Ticket | Group | A0 · Minimal cue | A · Baseline | B · Generic prompt | D · Skill v2 |
| --- | --- | --- | --- | --- | --- |
| x01-payment-reconciliation | stakeholder | 1/5 · 0/5 · 0q | 1/5 · 0/5 · 0q | 1/5 · 0/5 · 0q | 0/5 · 0/5 · 1q |
| x02-subscription-lifecycle | stakeholder | 1/5 · 0/5 · 0q | 1/5 · 0/5 · 0q | 4/5 · 3/5 · 7q | 4/5 · 0/5 · 10q |
| x03-call-routing | stakeholder | 1/5 · 0/5 · 0q | 1/5 · 0/5 · 0q | 2/5 · 1/5 · 4q | 5/5 · 2/5 · 9q |
| x04-event-processing | stakeholder | 0/5 · 0/5 · 0q | 0/5 · 0/5 · 0q | 2/5 · 0/5 · 4q | 1/5 · 0/5 · 2q |
| x05-authorization-change | mixed | 2/5 · 0/5 · 0q | 2/5 · 0/5 · 0q | 3/5 · 2/5 · 4q | 3/5 · 3/5 · 8q |
| x06-legacy-integration | mixed | 2/5 · 0/5 · 0q | 1/5 · 0/5 · 0q | 2/5 · 1/5 · 5q | 2/5 · 0/5 · 5q |
| x07-api-pagination-cache | repository | 5/5 · N/A · 0q | 5/5 · N/A · 0q | 5/5 · N/A · 0q | 5/5 · N/A · 0q |
| x08-order-billing-update | well_defined | 5/5 · N/A · 0q | 5/5 · N/A · 0q | 5/5 · N/A · 0q | 4/5 · N/A · 0q |

## Matched blocks

Descriptive only. The interval resamples whole tickets (2000 seeded draws). With few tickets it is not a significance test, and "no difference seen" is not proof of equivalence.

| Tier | Candidate vs baseline | Metric | Scope | Complete blocks | Incomplete | N/A | Compared | Candidate only | Baseline only | Both | Neither | Change (pp) | Interval (pp) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| primary | baseline vs minimal | aligned | all | 40 | 0 | 0 | 40 | 1 | 2 | 15 | 22 | -2.5 | -8 to 0 |
| primary | baseline vs minimal | aligned | stakeholder | 20 | 0 | 0 | 20 | 1 | 1 | 2 | 16 | 0.0 | 0 to 0 |
| primary | baseline vs minimal | aligned | mixed | 10 | 0 | 0 | 10 | 0 | 1 | 3 | 6 | -10.0 | -20 to 0 |
| primary | baseline vs minimal | aligned | repository | 5 | 0 | 0 | 5 | 0 | 0 | 5 | 0 | 0.0 | n/a |
| primary | baseline vs minimal | aligned | well_defined | 5 | 0 | 0 | 5 | 0 | 0 | 5 | 0 | 0.0 | n/a |
| primary | baseline vs minimal | aligned | needs_stakeholder | 30 | 0 | 0 | 30 | 1 | 2 | 5 | 22 | -3.3 | -10 to 0 |
| primary | baseline vs minimal | aligned | no_question | 10 | 0 | 0 | 10 | 0 | 0 | 10 | 0 | 0.0 | 0 to 0 |
| primary | baseline vs minimal | alignedConfirmed | all | 40 | 0 | 10 | 30 | 0 | 0 | 0 | 30 | 0.0 | 0 to 0 |
| primary | baseline vs minimal | alignedConfirmed | stakeholder | 20 | 0 | 0 | 20 | 0 | 0 | 0 | 20 | 0.0 | 0 to 0 |
| primary | baseline vs minimal | alignedConfirmed | mixed | 10 | 0 | 0 | 10 | 0 | 0 | 0 | 10 | 0.0 | 0 to 0 |
| primary | baseline vs minimal | alignedConfirmed | repository | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | baseline vs minimal | alignedConfirmed | well_defined | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | baseline vs minimal | alignedConfirmed | needs_stakeholder | 30 | 0 | 0 | 30 | 0 | 0 | 0 | 30 | 0.0 | 0 to 0 |
| primary | baseline vs minimal | alignedConfirmed | no_question | 10 | 0 | 10 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | generic vs baseline | aligned | all | 40 | 0 | 0 | 40 | 9 | 1 | 15 | 15 | 20.0 | 8 to 35 |
| primary | generic vs baseline | aligned | stakeholder | 20 | 0 | 0 | 20 | 6 | 0 | 3 | 11 | 30.0 | 10 to 50 |
| primary | generic vs baseline | aligned | mixed | 10 | 0 | 0 | 10 | 3 | 1 | 2 | 4 | 20.0 | 20 to 20 |
| primary | generic vs baseline | aligned | repository | 5 | 0 | 0 | 5 | 0 | 0 | 5 | 0 | 0.0 | n/a |
| primary | generic vs baseline | aligned | well_defined | 5 | 0 | 0 | 5 | 0 | 0 | 5 | 0 | 0.0 | n/a |
| primary | generic vs baseline | aligned | needs_stakeholder | 30 | 0 | 0 | 30 | 9 | 1 | 5 | 15 | 26.7 | 13 to 43 |
| primary | generic vs baseline | aligned | no_question | 10 | 0 | 0 | 10 | 0 | 0 | 10 | 0 | 0.0 | 0 to 0 |
| primary | generic vs baseline | alignedConfirmed | all | 40 | 0 | 10 | 30 | 7 | 0 | 0 | 23 | 23.3 | 7 to 40 |
| primary | generic vs baseline | alignedConfirmed | stakeholder | 20 | 0 | 0 | 20 | 4 | 0 | 0 | 16 | 20.0 | 0 to 45 |
| primary | generic vs baseline | alignedConfirmed | mixed | 10 | 0 | 0 | 10 | 3 | 0 | 0 | 7 | 30.0 | 20 to 40 |
| primary | generic vs baseline | alignedConfirmed | repository | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | generic vs baseline | alignedConfirmed | well_defined | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | generic vs baseline | alignedConfirmed | needs_stakeholder | 30 | 0 | 0 | 30 | 7 | 0 | 0 | 23 | 23.3 | 7 to 40 |
| primary | generic vs baseline | alignedConfirmed | no_question | 10 | 0 | 10 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | skill_v2 vs baseline | aligned | all | 40 | 0 | 0 | 40 | 11 | 3 | 13 | 13 | 20.0 | -3 to 43 |
| primary | skill_v2 vs baseline | aligned | stakeholder | 20 | 0 | 0 | 20 | 8 | 1 | 2 | 9 | 35.0 | 0 to 70 |
| primary | skill_v2 vs baseline | aligned | mixed | 10 | 0 | 0 | 10 | 3 | 1 | 2 | 4 | 20.0 | 20 to 20 |
| primary | skill_v2 vs baseline | aligned | repository | 5 | 0 | 0 | 5 | 0 | 0 | 5 | 0 | 0.0 | n/a |
| primary | skill_v2 vs baseline | aligned | well_defined | 5 | 0 | 0 | 5 | 0 | 1 | 4 | 0 | -20.0 | n/a |
| primary | skill_v2 vs baseline | aligned | needs_stakeholder | 30 | 0 | 0 | 30 | 11 | 2 | 4 | 13 | 30.0 | 7 to 57 |
| primary | skill_v2 vs baseline | aligned | no_question | 10 | 0 | 0 | 10 | 0 | 1 | 9 | 0 | -10.0 | -20 to 0 |
| primary | skill_v2 vs baseline | alignedConfirmed | all | 40 | 0 | 10 | 30 | 5 | 0 | 0 | 25 | 16.7 | 0 to 37 |
| primary | skill_v2 vs baseline | alignedConfirmed | stakeholder | 20 | 0 | 0 | 20 | 2 | 0 | 0 | 18 | 10.0 | 0 to 30 |
| primary | skill_v2 vs baseline | alignedConfirmed | mixed | 10 | 0 | 0 | 10 | 3 | 0 | 0 | 7 | 30.0 | 0 to 60 |
| primary | skill_v2 vs baseline | alignedConfirmed | repository | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | skill_v2 vs baseline | alignedConfirmed | well_defined | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | skill_v2 vs baseline | alignedConfirmed | needs_stakeholder | 30 | 0 | 0 | 30 | 5 | 0 | 0 | 25 | 16.7 | 0 to 37 |
| primary | skill_v2 vs baseline | alignedConfirmed | no_question | 10 | 0 | 10 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| additional | skill_v2 vs generic | aligned | all | 40 | 0 | 0 | 40 | 6 | 6 | 18 | 10 | 0.0 | -13 to 18 |
| additional | skill_v2 vs generic | aligned | stakeholder | 20 | 0 | 0 | 20 | 4 | 3 | 6 | 7 | 5.0 | -20 to 40 |
| additional | skill_v2 vs generic | aligned | mixed | 10 | 0 | 0 | 10 | 2 | 2 | 3 | 3 | 0.0 | 0 to 0 |
| additional | skill_v2 vs generic | aligned | repository | 5 | 0 | 0 | 5 | 0 | 0 | 5 | 0 | 0.0 | n/a |
| additional | skill_v2 vs generic | aligned | well_defined | 5 | 0 | 0 | 5 | 0 | 1 | 4 | 0 | -20.0 | n/a |
| additional | skill_v2 vs generic | aligned | needs_stakeholder | 30 | 0 | 0 | 30 | 6 | 5 | 9 | 10 | 3.3 | -13 to 27 |
| additional | skill_v2 vs generic | aligned | no_question | 10 | 0 | 0 | 10 | 0 | 1 | 9 | 0 | -10.0 | -20 to 0 |
| additional | skill_v2 vs generic | alignedConfirmed | all | 40 | 0 | 10 | 30 | 4 | 6 | 1 | 19 | -6.7 | -30 to 13 |
| additional | skill_v2 vs generic | alignedConfirmed | stakeholder | 20 | 0 | 0 | 20 | 2 | 4 | 0 | 14 | -10.0 | -45 to 15 |
| additional | skill_v2 vs generic | alignedConfirmed | mixed | 10 | 0 | 0 | 10 | 2 | 2 | 1 | 5 | 0.0 | -20 to 20 |
| additional | skill_v2 vs generic | alignedConfirmed | repository | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| additional | skill_v2 vs generic | alignedConfirmed | well_defined | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| additional | skill_v2 vs generic | alignedConfirmed | needs_stakeholder | 30 | 0 | 0 | 30 | 4 | 6 | 1 | 19 | -6.7 | -30 to 13 |
| additional | skill_v2 vs generic | alignedConfirmed | no_question | 10 | 0 | 10 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
