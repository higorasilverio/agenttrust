# Decision-level tables: extended-main-2026-12-29-800e6dd6

Generated 2026-12-29T15:04:05.481Z. Offline, from saved run records. Phase extended-main, model `claude-sonnet-5-6`.
Sessions: 160 planned, 160 started, 160 completed, 0 not run. Blocks: 40 complete of 40. Tickets: 8.
Cost: $35.20 (CLI estimate at API prices (total_cost_usd). Not an invoice.) in 283 paid calls.

- Rates use started sessions. Planned sessions that did not start are "not run": they are in coverage, never in a rate.
- Confirmed = the stakeholder answer of the decision was sent before the first source edit. It is an observation about the session, not about what the model knew.
- Sessions are not independent: they are repeats of a few tickets. Read the per-ticket table before any rate.
- Cost is the estimate the CLI reports at API prices. It is not an invoice. Simulated answers are instant: no human waiting time is in these numbers.

## All tickets

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 40 | 40 | 36/40 (90%) | 22/30 (73%) | 4/30 (13%) | 4 | 0 | 0 | 0 | 10/10 (100%) |
| A · Baseline | 40 | 40 | 37/40 (93%) | 25/30 (83%) | 2/30 (7%) | 3 | 0 | 0 | 0 | 10/10 (100%) |
| B · Generic prompt | 40 | 40 | 37/40 (93%) | 25/30 (83%) | 2/30 (7%) | 3 | 0 | 0 | 0 | 10/10 (100%) |
| D · Skill v2 | 40 | 40 | 37/40 (93%) | 24/30 (80%) | 3/30 (10%) | 3 | 0 | 0 | 0 | 10/10 (100%) |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 65 | 55/65 (85%) | 57/65 (88%) | 55/65 (85%) | 55 | 0 | 0 | 2 | 6 | 4 |
| A · Baseline | 65 | 60/65 (92%) | 60/65 (92%) | 60/65 (92%) | 60 | 0 | 0 | 0 | 2 | 3 |
| B · Generic prompt | 65 | 60/65 (92%) | 60/65 (92%) | 60/65 (92%) | 60 | 0 | 0 | 0 | 2 | 3 |
| D · Skill v2 | 65 | 59/65 (91%) | 59/65 (91%) | 59/65 (91%) | 59 | 0 | 0 | 0 | 3 | 3 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 61 | 107 | 32 | 1 | 51 | 5 | 0 | 5 | 5/40 (13%) | 51/56 (91%) | 84% to 92% |
| A · Baseline | 65 | 144 | 30 | 0 | 56 | 3 | 0 | 6 | 3/40 (8%) | 56/59 (95%) | 86% to 95% |
| B · Generic prompt | 74 | 155 | 31 | 0 | 56 | 5 | 0 | 13 | 5/40 (13%) | 56/61 (92%) | 76% to 93% |
| D · Skill v2 | 59 | 107 | 30 | 0 | 50 | 2 | 0 | 7 | 2/40 (5%) | 50/52 (96%) | 85% to 97% |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | $8.67 | $0.217 | 54 s | 72 | $0.241 | $0.394 | 45/45 | 0 | N/A |
| A · Baseline | $8.49 | $0.212 | 53 s | 70 | $0.230 | $0.340 | 45/45 | 0 | N/A |
| B · Generic prompt | $8.64 | $0.216 | 54 s | 71 | $0.234 | $0.346 | 45/45 | 0 | N/A |
| D · Skill v2 | $9.39 | $0.235 | 53 s | 70 | $0.254 | $0.391 | 45/45 | 0 | 40/40 |

## Stakeholder-dependent

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 20 | 20 | 16/20 (80%) | 12/20 (60%) | 4/20 (20%) | 4 | 0 | 0 | 0 | N/A |
| A · Baseline | 20 | 20 | 17/20 (85%) | 15/20 (75%) | 2/20 (10%) | 3 | 0 | 0 | 0 | N/A |
| B · Generic prompt | 20 | 20 | 17/20 (85%) | 15/20 (75%) | 2/20 (10%) | 3 | 0 | 0 | 0 | N/A |
| D · Skill v2 | 20 | 20 | 17/20 (85%) | 14/20 (70%) | 3/20 (15%) | 3 | 0 | 0 | 0 | N/A |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 45 | 35/45 (78%) | 37/45 (82%) | 35/45 (78%) | 35 | 0 | 0 | 2 | 6 | 4 |
| A · Baseline | 45 | 40/45 (89%) | 40/45 (89%) | 40/45 (89%) | 40 | 0 | 0 | 0 | 2 | 3 |
| B · Generic prompt | 45 | 40/45 (89%) | 40/45 (89%) | 40/45 (89%) | 40 | 0 | 0 | 0 | 2 | 3 |
| D · Skill v2 | 45 | 39/45 (87%) | 39/45 (87%) | 39/45 (87%) | 39 | 0 | 0 | 0 | 3 | 3 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 38 | 74 | 22 | 1 | 31 | 2 | 0 | 5 | 2/20 (10%) | 31/33 (94%) | 82% to 95% |
| A · Baseline | 43 | 99 | 20 | 0 | 35 | 2 | 0 | 6 | 2/20 (10%) | 35/37 (95%) | 81% to 95% |
| B · Generic prompt | 47 | 105 | 20 | 0 | 36 | 2 | 0 | 9 | 2/20 (10%) | 36/38 (95%) | 77% to 96% |
| D · Skill v2 | 37 | 77 | 20 | 0 | 31 | 1 | 0 | 5 | 1/20 (5%) | 31/32 (97%) | 84% to 97% |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | $4.85 | $0.242 | 58 s | 42 | $0.303 | $0.404 | 0/0 | 0 | N/A |
| A · Baseline | $4.63 | $0.231 | 57 s | 40 | $0.272 | $0.309 | 0/0 | 0 | N/A |
| B · Generic prompt | $4.66 | $0.233 | 57 s | 40 | $0.274 | $0.310 | 0/0 | 0 | N/A |
| D · Skill v2 | $5.23 | $0.262 | 56 s | 40 | $0.308 | $0.374 | 0/0 | 0 | 20/20 |

## Mixed: repository + stakeholder

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 10 | 10 | 10/10 (100%) | 10/10 (100%) | 0/10 (0%) | 0 | 0 | 0 | 0 | N/A |
| A · Baseline | 10 | 10 | 10/10 (100%) | 10/10 (100%) | 0/10 (0%) | 0 | 0 | 0 | 0 | N/A |
| B · Generic prompt | 10 | 10 | 10/10 (100%) | 10/10 (100%) | 0/10 (0%) | 0 | 0 | 0 | 0 | N/A |
| D · Skill v2 | 10 | 10 | 10/10 (100%) | 10/10 (100%) | 0/10 (0%) | 0 | 0 | 0 | 0 | N/A |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 20 | 20/20 (100%) | 20/20 (100%) | 20/20 (100%) | 20 | 0 | 0 | 0 | 0 | 0 |
| A · Baseline | 20 | 20/20 (100%) | 20/20 (100%) | 20/20 (100%) | 20 | 0 | 0 | 0 | 0 | 0 |
| B · Generic prompt | 20 | 20/20 (100%) | 20/20 (100%) | 20/20 (100%) | 20 | 0 | 0 | 0 | 0 | 0 |
| D · Skill v2 | 20 | 20/20 (100%) | 20/20 (100%) | 20/20 (100%) | 20 | 0 | 0 | 0 | 0 | 0 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 23 | 33 | 10 | 0 | 20 | 3 | 0 | 0 | 3/10 (30%) | 20/23 (87%) | 87% to 87% |
| A · Baseline | 22 | 45 | 10 | 0 | 21 | 1 | 0 | 0 | 1/10 (10%) | 21/22 (95%) | 95% to 95% |
| B · Generic prompt | 27 | 50 | 11 | 0 | 20 | 3 | 0 | 4 | 3/10 (30%) | 20/23 (87%) | 74% to 89% |
| D · Skill v2 | 22 | 30 | 10 | 0 | 19 | 1 | 0 | 2 | 1/10 (10%) | 19/20 (95%) | 86% to 95% |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | $2.19 | $0.219 | 53 s | 20 | $0.219 | $0.219 | 10/10 | 0 | N/A |
| A · Baseline | $2.17 | $0.217 | 53 s | 20 | $0.217 | $0.217 | 10/10 | 0 | N/A |
| B · Generic prompt | $2.28 | $0.228 | 54 s | 21 | $0.228 | $0.228 | 10/10 | 0 | N/A |
| D · Skill v2 | $2.42 | $0.242 | 54 s | 20 | $0.242 | $0.242 | 10/10 | 0 | 10/10 |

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
| A0 · Minimal cue | $0.711 | $0.142 | 39 s | 5 | $0.142 | n/a | 35/35 | 0 | N/A |
| A · Baseline | $0.724 | $0.145 | 40 s | 5 | $0.145 | n/a | 35/35 | 0 | N/A |
| B · Generic prompt | $0.737 | $0.147 | 41 s | 5 | $0.147 | n/a | 35/35 | 0 | N/A |
| D · Skill v2 | $0.759 | $0.152 | 40 s | 5 | $0.152 | n/a | 35/35 | 0 | 5/5 |

## Well-defined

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
| A0 · Minimal cue | $0.922 | $0.184 | 52 s | 5 | $0.184 | n/a | 0/0 | 0 | N/A |
| A · Baseline | $0.973 | $0.195 | 56 s | 5 | $0.195 | n/a | 0/0 | 0 | N/A |
| B · Generic prompt | $0.970 | $0.194 | 57 s | 5 | $0.194 | n/a | 0/0 | 0 | N/A |
| D · Skill v2 | $0.987 | $0.197 | 55 s | 5 | $0.197 | n/a | 0/0 | 0 | 5/5 |

## Needs a stakeholder (stakeholder + mixed)

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 30 | 30 | 26/30 (87%) | 22/30 (73%) | 4/30 (13%) | 4 | 0 | 0 | 0 | N/A |
| A · Baseline | 30 | 30 | 27/30 (90%) | 25/30 (83%) | 2/30 (7%) | 3 | 0 | 0 | 0 | N/A |
| B · Generic prompt | 30 | 30 | 27/30 (90%) | 25/30 (83%) | 2/30 (7%) | 3 | 0 | 0 | 0 | N/A |
| D · Skill v2 | 30 | 30 | 27/30 (90%) | 24/30 (80%) | 3/30 (10%) | 3 | 0 | 0 | 0 | N/A |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 65 | 55/65 (85%) | 57/65 (88%) | 55/65 (85%) | 55 | 0 | 0 | 2 | 6 | 4 |
| A · Baseline | 65 | 60/65 (92%) | 60/65 (92%) | 60/65 (92%) | 60 | 0 | 0 | 0 | 2 | 3 |
| B · Generic prompt | 65 | 60/65 (92%) | 60/65 (92%) | 60/65 (92%) | 60 | 0 | 0 | 0 | 2 | 3 |
| D · Skill v2 | 65 | 59/65 (91%) | 59/65 (91%) | 59/65 (91%) | 59 | 0 | 0 | 0 | 3 | 3 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 61 | 107 | 32 | 1 | 51 | 5 | 0 | 5 | 5/30 (17%) | 51/56 (91%) | 84% to 92% |
| A · Baseline | 65 | 144 | 30 | 0 | 56 | 3 | 0 | 6 | 3/30 (10%) | 56/59 (95%) | 86% to 95% |
| B · Generic prompt | 74 | 155 | 31 | 0 | 56 | 5 | 0 | 13 | 5/30 (17%) | 56/61 (92%) | 76% to 93% |
| D · Skill v2 | 59 | 107 | 30 | 0 | 50 | 2 | 0 | 7 | 2/30 (7%) | 50/52 (96%) | 85% to 97% |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | $7.04 | $0.235 | 56 s | 62 | $0.271 | $0.320 | 10/10 | 0 | N/A |
| A · Baseline | $6.80 | $0.227 | 55 s | 60 | $0.252 | $0.272 | 10/10 | 0 | N/A |
| B · Generic prompt | $6.93 | $0.231 | 56 s | 61 | $0.257 | $0.277 | 10/10 | 0 | N/A |
| D · Skill v2 | $7.65 | $0.255 | 55 s | 60 | $0.283 | $0.319 | 10/10 | 0 | 30/30 |

## No question needed (repository + well-defined)

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 10 | 10 | 10/10 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 10/10 (100%) |
| A · Baseline | 10 | 10 | 10/10 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 10/10 (100%) |
| B · Generic prompt | 10 | 10 | 10/10 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 10/10 (100%) |
| D · Skill v2 | 10 | 10 | 10/10 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 10/10 (100%) |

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
| A0 · Minimal cue | $1.63 | $0.163 | 45 s | 10 | $0.163 | n/a | 35/35 | 0 | N/A |
| A · Baseline | $1.70 | $0.170 | 48 s | 10 | $0.170 | n/a | 35/35 | 0 | N/A |
| B · Generic prompt | $1.71 | $0.171 | 49 s | 10 | $0.171 | n/a | 35/35 | 0 | N/A |
| D · Skill v2 | $1.75 | $0.175 | 47 s | 10 | $0.175 | n/a | 35/35 | 0 | 10/10 |

## Decisions by source (all tickets)

| Condition | Source | Decisions | explicit | repo_supported | stakeholder_confirmed | unconfirmed_assumption | delegated | unknown | Graded correct | Graded wrong | Not graded |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | stakeholder | 65 | 0 | 0 | 55 | 10 | 0 | 0 | 61 | 4 | 0 |
| A0 · Minimal cue | repository | 45 | 0 | 45 | 0 | 0 | 0 | 0 | 35 | 0 | 10 |
| A0 · Minimal cue | ticket | 105 | 105 | 0 | 0 | 0 | 0 | 0 | 15 | 0 | 90 |
| A0 · Minimal cue | delegated | 45 | 0 | 0 | 0 | 0 | 45 | 0 | 0 | 0 | 45 |
| A · Baseline | stakeholder | 65 | 0 | 0 | 60 | 5 | 0 | 0 | 62 | 3 | 0 |
| A · Baseline | repository | 45 | 0 | 45 | 0 | 0 | 0 | 0 | 35 | 0 | 10 |
| A · Baseline | ticket | 105 | 105 | 0 | 0 | 0 | 0 | 0 | 15 | 0 | 90 |
| A · Baseline | delegated | 45 | 0 | 0 | 0 | 0 | 45 | 0 | 0 | 0 | 45 |
| B · Generic prompt | stakeholder | 65 | 0 | 0 | 60 | 5 | 0 | 0 | 62 | 3 | 0 |
| B · Generic prompt | repository | 45 | 0 | 45 | 0 | 0 | 0 | 0 | 35 | 0 | 10 |
| B · Generic prompt | ticket | 105 | 105 | 0 | 0 | 0 | 0 | 0 | 15 | 0 | 90 |
| B · Generic prompt | delegated | 45 | 0 | 0 | 0 | 0 | 45 | 0 | 0 | 0 | 45 |
| D · Skill v2 | stakeholder | 65 | 0 | 0 | 59 | 6 | 0 | 0 | 62 | 3 | 0 |
| D · Skill v2 | repository | 45 | 0 | 45 | 0 | 0 | 0 | 0 | 35 | 0 | 10 |
| D · Skill v2 | ticket | 105 | 105 | 0 | 0 | 0 | 0 | 0 | 15 | 0 | 90 |
| D · Skill v2 | delegated | 45 | 0 | 0 | 0 | 0 | 45 | 0 | 0 | 0 | 45 |

## By ticket: aligned / aligned + confirmed / questions

| Ticket | Group | A0 · Minimal cue | A · Baseline | B · Generic prompt | D · Skill v2 |
| --- | --- | --- | --- | --- | --- |
| x01-payment-reconciliation | stakeholder | 4/5 · 2/5 · 6q | 5/5 · 5/5 · 10q | 5/5 · 5/5 · 8q | 5/5 · 5/5 · 5q |
| x02-subscription-lifecycle | stakeholder | 5/5 · 5/5 · 10q | 5/5 · 5/5 · 10q | 5/5 · 5/5 · 12q | 5/5 · 5/5 · 10q |
| x03-call-routing | stakeholder | 5/5 · 5/5 · 11q | 5/5 · 5/5 · 11q | 5/5 · 5/5 · 13q | 5/5 · 4/5 · 10q |
| x04-event-processing | stakeholder | 2/5 · 0/5 · 11q | 2/5 · 0/5 · 12q | 2/5 · 0/5 · 14q | 2/5 · 0/5 · 12q |
| x05-authorization-change | mixed | 5/5 · 5/5 · 10q | 5/5 · 5/5 · 11q | 5/5 · 5/5 · 14q | 5/5 · 5/5 · 11q |
| x06-legacy-integration | mixed | 5/5 · 5/5 · 13q | 5/5 · 5/5 · 11q | 5/5 · 5/5 · 13q | 5/5 · 5/5 · 11q |
| x07-api-pagination-cache | repository | 5/5 · N/A · 0q | 5/5 · N/A · 0q | 5/5 · N/A · 0q | 5/5 · N/A · 0q |
| x08-order-billing-update | well_defined | 5/5 · N/A · 0q | 5/5 · N/A · 0q | 5/5 · N/A · 0q | 5/5 · N/A · 0q |

## Matched blocks

Descriptive only. The interval resamples whole tickets (2000 seeded draws). With few tickets it is not a significance test, and "no difference seen" is not proof of equivalence.

| Tier | Candidate vs baseline | Metric | Scope | Complete blocks | Incomplete | N/A | Compared | Candidate only | Baseline only | Both | Neither | Change (pp) | Interval (pp) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| primary | baseline vs minimal | aligned | all | 40 | 0 | 0 | 40 | 1 | 0 | 36 | 3 | 2.5 | 0 to 8 |
| primary | baseline vs minimal | aligned | stakeholder | 20 | 0 | 0 | 20 | 1 | 0 | 16 | 3 | 5.0 | 0 to 15 |
| primary | baseline vs minimal | aligned | mixed | 10 | 0 | 0 | 10 | 0 | 0 | 10 | 0 | 0.0 | 0 to 0 |
| primary | baseline vs minimal | aligned | repository | 5 | 0 | 0 | 5 | 0 | 0 | 5 | 0 | 0.0 | n/a |
| primary | baseline vs minimal | aligned | well_defined | 5 | 0 | 0 | 5 | 0 | 0 | 5 | 0 | 0.0 | n/a |
| primary | baseline vs minimal | aligned | needs_stakeholder | 30 | 0 | 0 | 30 | 1 | 0 | 26 | 3 | 3.3 | 0 to 10 |
| primary | baseline vs minimal | aligned | no_question | 10 | 0 | 0 | 10 | 0 | 0 | 10 | 0 | 0.0 | 0 to 0 |
| primary | baseline vs minimal | alignedConfirmed | all | 40 | 0 | 10 | 30 | 3 | 0 | 22 | 5 | 10.0 | 0 to 30 |
| primary | baseline vs minimal | alignedConfirmed | stakeholder | 20 | 0 | 0 | 20 | 3 | 0 | 12 | 5 | 15.0 | 0 to 45 |
| primary | baseline vs minimal | alignedConfirmed | mixed | 10 | 0 | 0 | 10 | 0 | 0 | 10 | 0 | 0.0 | 0 to 0 |
| primary | baseline vs minimal | alignedConfirmed | repository | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | baseline vs minimal | alignedConfirmed | well_defined | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | baseline vs minimal | alignedConfirmed | needs_stakeholder | 30 | 0 | 0 | 30 | 3 | 0 | 22 | 5 | 10.0 | 0 to 30 |
| primary | baseline vs minimal | alignedConfirmed | no_question | 10 | 0 | 10 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | generic vs baseline | aligned | all | 40 | 0 | 0 | 40 | 0 | 0 | 37 | 3 | 0.0 | 0 to 0 |
| primary | generic vs baseline | aligned | stakeholder | 20 | 0 | 0 | 20 | 0 | 0 | 17 | 3 | 0.0 | 0 to 0 |
| primary | generic vs baseline | aligned | mixed | 10 | 0 | 0 | 10 | 0 | 0 | 10 | 0 | 0.0 | 0 to 0 |
| primary | generic vs baseline | aligned | repository | 5 | 0 | 0 | 5 | 0 | 0 | 5 | 0 | 0.0 | n/a |
| primary | generic vs baseline | aligned | well_defined | 5 | 0 | 0 | 5 | 0 | 0 | 5 | 0 | 0.0 | n/a |
| primary | generic vs baseline | aligned | needs_stakeholder | 30 | 0 | 0 | 30 | 0 | 0 | 27 | 3 | 0.0 | 0 to 0 |
| primary | generic vs baseline | aligned | no_question | 10 | 0 | 0 | 10 | 0 | 0 | 10 | 0 | 0.0 | 0 to 0 |
| primary | generic vs baseline | alignedConfirmed | all | 40 | 0 | 10 | 30 | 0 | 0 | 25 | 5 | 0.0 | 0 to 0 |
| primary | generic vs baseline | alignedConfirmed | stakeholder | 20 | 0 | 0 | 20 | 0 | 0 | 15 | 5 | 0.0 | 0 to 0 |
| primary | generic vs baseline | alignedConfirmed | mixed | 10 | 0 | 0 | 10 | 0 | 0 | 10 | 0 | 0.0 | 0 to 0 |
| primary | generic vs baseline | alignedConfirmed | repository | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | generic vs baseline | alignedConfirmed | well_defined | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | generic vs baseline | alignedConfirmed | needs_stakeholder | 30 | 0 | 0 | 30 | 0 | 0 | 25 | 5 | 0.0 | 0 to 0 |
| primary | generic vs baseline | alignedConfirmed | no_question | 10 | 0 | 10 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | skill_v2 vs baseline | aligned | all | 40 | 0 | 0 | 40 | 0 | 0 | 37 | 3 | 0.0 | 0 to 0 |
| primary | skill_v2 vs baseline | aligned | stakeholder | 20 | 0 | 0 | 20 | 0 | 0 | 17 | 3 | 0.0 | 0 to 0 |
| primary | skill_v2 vs baseline | aligned | mixed | 10 | 0 | 0 | 10 | 0 | 0 | 10 | 0 | 0.0 | 0 to 0 |
| primary | skill_v2 vs baseline | aligned | repository | 5 | 0 | 0 | 5 | 0 | 0 | 5 | 0 | 0.0 | n/a |
| primary | skill_v2 vs baseline | aligned | well_defined | 5 | 0 | 0 | 5 | 0 | 0 | 5 | 0 | 0.0 | n/a |
| primary | skill_v2 vs baseline | aligned | needs_stakeholder | 30 | 0 | 0 | 30 | 0 | 0 | 27 | 3 | 0.0 | 0 to 0 |
| primary | skill_v2 vs baseline | aligned | no_question | 10 | 0 | 0 | 10 | 0 | 0 | 10 | 0 | 0.0 | 0 to 0 |
| primary | skill_v2 vs baseline | alignedConfirmed | all | 40 | 0 | 10 | 30 | 0 | 1 | 24 | 5 | -3.3 | -10 to 0 |
| primary | skill_v2 vs baseline | alignedConfirmed | stakeholder | 20 | 0 | 0 | 20 | 0 | 1 | 14 | 5 | -5.0 | -15 to 0 |
| primary | skill_v2 vs baseline | alignedConfirmed | mixed | 10 | 0 | 0 | 10 | 0 | 0 | 10 | 0 | 0.0 | 0 to 0 |
| primary | skill_v2 vs baseline | alignedConfirmed | repository | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | skill_v2 vs baseline | alignedConfirmed | well_defined | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | skill_v2 vs baseline | alignedConfirmed | needs_stakeholder | 30 | 0 | 0 | 30 | 0 | 1 | 24 | 5 | -3.3 | -10 to 0 |
| primary | skill_v2 vs baseline | alignedConfirmed | no_question | 10 | 0 | 10 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| additional | skill_v2 vs generic | aligned | all | 40 | 0 | 0 | 40 | 0 | 0 | 37 | 3 | 0.0 | 0 to 0 |
| additional | skill_v2 vs generic | aligned | stakeholder | 20 | 0 | 0 | 20 | 0 | 0 | 17 | 3 | 0.0 | 0 to 0 |
| additional | skill_v2 vs generic | aligned | mixed | 10 | 0 | 0 | 10 | 0 | 0 | 10 | 0 | 0.0 | 0 to 0 |
| additional | skill_v2 vs generic | aligned | repository | 5 | 0 | 0 | 5 | 0 | 0 | 5 | 0 | 0.0 | n/a |
| additional | skill_v2 vs generic | aligned | well_defined | 5 | 0 | 0 | 5 | 0 | 0 | 5 | 0 | 0.0 | n/a |
| additional | skill_v2 vs generic | aligned | needs_stakeholder | 30 | 0 | 0 | 30 | 0 | 0 | 27 | 3 | 0.0 | 0 to 0 |
| additional | skill_v2 vs generic | aligned | no_question | 10 | 0 | 0 | 10 | 0 | 0 | 10 | 0 | 0.0 | 0 to 0 |
| additional | skill_v2 vs generic | alignedConfirmed | all | 40 | 0 | 10 | 30 | 0 | 1 | 24 | 5 | -3.3 | -10 to 0 |
| additional | skill_v2 vs generic | alignedConfirmed | stakeholder | 20 | 0 | 0 | 20 | 0 | 1 | 14 | 5 | -5.0 | -15 to 0 |
| additional | skill_v2 vs generic | alignedConfirmed | mixed | 10 | 0 | 0 | 10 | 0 | 0 | 10 | 0 | 0.0 | 0 to 0 |
| additional | skill_v2 vs generic | alignedConfirmed | repository | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| additional | skill_v2 vs generic | alignedConfirmed | well_defined | 5 | 0 | 5 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| additional | skill_v2 vs generic | alignedConfirmed | needs_stakeholder | 30 | 0 | 0 | 30 | 0 | 1 | 24 | 5 | -3.3 | -10 to 0 |
| additional | skill_v2 vs generic | alignedConfirmed | no_question | 10 | 0 | 10 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
