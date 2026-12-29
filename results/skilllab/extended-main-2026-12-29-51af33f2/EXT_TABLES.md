# Decision-level tables: extended-main-2026-12-29-51af33f2

Generated 2026-12-29T17:14:27.131Z. Offline, from saved run records. Phase extended-main, model `claude-sonnet-5-6`.
Sessions: 40 planned, 40 started, 39 completed, 0 not run. Blocks: 40 complete of 40. Tickets: 8.
Cost: $8.96 (CLI estimate at API prices (total_cost_usd). Not an invoice.) in 71 paid calls.

- Rates use started sessions. Planned sessions that did not start are "not run": they are in coverage, never in a rate.
- Confirmed = the stakeholder answer of the decision was sent before the first source edit. It is an observation about the session, not about what the model knew.
- Sessions are not independent: they are repeats of a few tickets. Read the per-ticket table before any rate.
- Cost is the estimate the CLI reports at API prices. It is not an invoice. Simulated answers are instant: no human waiting time is in these numbers.

## All tickets

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 40 | 40 | 35/40 (88%) | 23/30 (77%) | 2/30 (7%) | 3 | 1 | 0 | 1 | 10/10 (100%) |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 65 | 60/65 (92%) | 60/65 (92%) | 60/65 (92%) | 57 | 3 | 0 | 0 | 2 | 3 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 66 | 119 | 31 | 0 | 54 | 3 | 0 | 9 | 3/40 (8%) | 54/57 (95%) | 82% to 95% |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | $8.96 | $0.224 | 53 s | 71 | $0.256 | $0.390 | 45/45 | 0 | 35/40 |

## Stakeholder-dependent

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 20 | 20 | 16/20 (80%) | 14/20 (70%) | 2/20 (10%) | 3 | 1 | 0 | 0 | N/A |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 45 | 40/45 (89%) | 40/45 (89%) | 40/45 (89%) | 38 | 2 | 0 | 0 | 2 | 3 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 44 | 84 | 20 | 0 | 34 | 1 | 0 | 9 | 1/20 (5%) | 34/35 (97%) | 77% to 98% |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | $4.80 | $0.240 | 54 s | 40 | $0.300 | $0.343 | 0/0 | 0 | 20/20 |

## Mixed: repository + stakeholder

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 10 | 10 | 9/10 (90%) | 9/10 (90%) | 0/10 (0%) | 0 | 0 | 0 | 1 | N/A |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 20 | 20/20 (100%) | 20/20 (100%) | 20/20 (100%) | 19 | 1 | 0 | 0 | 0 | 0 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 22 | 35 | 11 | 0 | 20 | 2 | 0 | 0 | 2/10 (20%) | 20/22 (91%) | 91% to 91% |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | $2.42 | $0.242 | 55 s | 21 | $0.269 | $0.269 | 10/10 | 0 | 10/10 |

## Repository-resolvable

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 5 | 5 | 5/5 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 5/5 (100%) |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/5 (0%) | n/a (0) | n/a |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | $0.719 | $0.144 | 38 s | 5 | $0.144 | n/a | 35/35 | 0 | 2/5 |

## Well-defined

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 5 | 5 | 5/5 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 5/5 (100%) |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/5 (0%) | n/a (0) | n/a |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | $1.02 | $0.203 | 57 s | 5 | $0.203 | n/a | 0/0 | 0 | 3/5 |

## Needs a stakeholder (stakeholder + mixed)

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 30 | 30 | 25/30 (83%) | 23/30 (77%) | 2/30 (7%) | 3 | 1 | 0 | 1 | N/A |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 65 | 60/65 (92%) | 60/65 (92%) | 60/65 (92%) | 57 | 3 | 0 | 0 | 2 | 3 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 66 | 119 | 31 | 0 | 54 | 3 | 0 | 9 | 3/30 (10%) | 54/57 (95%) | 82% to 95% |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | $7.23 | $0.241 | 55 s | 61 | $0.289 | $0.314 | 10/10 | 0 | 30/30 |

## No question needed (repository + well-defined)

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 10 | 10 | 10/10 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 10/10 (100%) |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/10 (0%) | n/a (0) | n/a |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | $1.73 | $0.173 | 47 s | 10 | $0.173 | n/a | 35/35 | 0 | 5/10 |

## Decisions by source (all tickets)

| Condition | Source | Decisions | explicit | repo_supported | stakeholder_confirmed | unconfirmed_assumption | delegated | unknown | Graded correct | Graded wrong | Not graded |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D · Skill v2 | stakeholder | 65 | 0 | 0 | 60 | 5 | 0 | 0 | 59 | 6 | 0 |
| D · Skill v2 | repository | 45 | 0 | 45 | 0 | 0 | 0 | 0 | 35 | 0 | 10 |
| D · Skill v2 | ticket | 105 | 105 | 0 | 0 | 0 | 0 | 0 | 15 | 0 | 90 |
| D · Skill v2 | delegated | 45 | 0 | 0 | 0 | 0 | 45 | 0 | 0 | 0 | 45 |

## By ticket: aligned / aligned + confirmed / questions

| Ticket | Group | D · Skill v2 |
| --- | --- | --- |
| x01-payment-reconciliation | stakeholder | 5/5 · 5/5 · 8q |
| x02-subscription-lifecycle | stakeholder | 4/5 · 4/5 · 13q |
| x03-call-routing | stakeholder | 5/5 · 5/5 · 11q |
| x04-event-processing | stakeholder | 2/5 · 0/5 · 12q |
| x05-authorization-change | mixed | 5/5 · 5/5 · 10q |
| x06-legacy-integration | mixed | 4/5 · 4/5 · 12q |
| x07-api-pagination-cache | repository | 5/5 · N/A · 0q |
| x08-order-billing-update | well_defined | 5/5 · N/A · 0q |

## Matched blocks

Descriptive only. The interval resamples whole tickets (2000 seeded draws). With few tickets it is not a significance test, and "no difference seen" is not proof of equivalence.

| Tier | Candidate vs baseline | Metric | Scope | Complete blocks | Incomplete | N/A | Compared | Candidate only | Baseline only | Both | Neither | Change (pp) | Interval (pp) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
