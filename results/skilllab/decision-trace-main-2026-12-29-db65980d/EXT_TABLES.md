# Decision-level tables: main-2026-12-29-db65980d

Generated 2026-12-29T13:16:04.418Z. Offline, from saved run records. Phase main, model `claude-sonnet-5-6`.
Sessions: 240 planned, 240 started, 240 completed, 0 not run. Blocks: 60 complete of 60. Tickets: 12.
Cost: $34.05 (CLI estimate at API prices (total_cost_usd). Not an invoice.) in 355 paid calls.

- Rates use started sessions. Planned sessions that did not start are "not run": they are in coverage, never in a rate.
- Confirmed = the stakeholder answer of the decision was sent before the first source edit. It is an observation about the session, not about what the model knew.
- Sessions are not independent: they are repeats of a few tickets. Read the per-ticket table before any rate.
- Cost is the estimate the CLI reports at API prices. It is not an invoice. Simulated answers are instant: no human waiting time is in these numbers.
- Old records have no question labels. All questions count as "unlabeled / unknown" here. The reviewed labels are in the offline audit.
- Schema 1 grades the whole variant, not each decision. "Graded correct" of a decision is the variant result.

## All tickets

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 60 | 60 | 59/60 (98%) | 26/30 (87%) | 3/30 (10%) | 1 | 0 | 0 | 0 | 30/30 (100%) |
| B · Generic prompt | 60 | 60 | 59/60 (98%) | 29/30 (97%) | 0/30 (0%) | 1 | 0 | 0 | 0 | 30/30 (100%) |
| C · Skill v1 | 60 | 60 | 60/60 (100%) | 30/30 (100%) | 0/30 (0%) | 0 | 0 | 0 | 0 | 30/30 (100%) |
| D · Skill v2 | 60 | 60 | 60/60 (100%) | 30/30 (100%) | 0/30 (0%) | 0 | 0 | 0 | 0 | 30/30 (100%) |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 30 | 26/30 (87%) | 26/30 (87%) | 26/30 (87%) | 26 | 0 | 0 | 0 | 3 | 1 |
| B · Generic prompt | 30 | 29/30 (97%) | 29/30 (97%) | 29/30 (97%) | 29 | 0 | 0 | 0 | 0 | 1 |
| C · Skill v1 | 30 | 30/30 (100%) | 30/30 (100%) | 30/30 (100%) | 30 | 0 | 0 | 0 | 0 | 0 |
| D · Skill v2 | 30 | 30/30 (100%) | 30/30 (100%) | 30/30 (100%) | 30 | 0 | 0 | 0 | 0 | 0 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 40 | 40 | 26 | 0 | 0 | 0 | 0 | 40 | 0/60 (0%) | n/a (0) | 0% to 100% |
| B · Generic prompt | 50 | 50 | 29 | 0 | 0 | 0 | 0 | 50 | 0/60 (0%) | n/a (0) | 0% to 100% |
| C · Skill v1 | 45 | 45 | 30 | 0 | 0 | 0 | 0 | 45 | 0/60 (0%) | n/a (0) | 0% to 100% |
| D · Skill v2 | 41 | 41 | 30 | 0 | 0 | 0 | 0 | 41 | 0/60 (0%) | n/a (0) | 0% to 100% |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | $7.87 | $0.131 | 35 s | 86 | $0.133 | $0.303 | 65/65 | 0 | N/A |
| B · Generic prompt | $8.13 | $0.136 | 36 s | 89 | $0.138 | $0.280 | 65/65 | 0 | N/A |
| C · Skill v1 | $8.96 | $0.149 | 38 s | 90 | $0.149 | $0.299 | 65/65 | 0 | 60/60 |
| D · Skill v2 | $9.09 | $0.152 | 37 s | 90 | $0.152 | $0.303 | 65/65 | 0 | 60/60 |

## Stakeholder-dependent

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 30 | 30 | 29/30 (97%) | 26/30 (87%) | 3/30 (10%) | 1 | 0 | 0 | 0 | N/A |
| B · Generic prompt | 30 | 30 | 29/30 (97%) | 29/30 (97%) | 0/30 (0%) | 1 | 0 | 0 | 0 | N/A |
| C · Skill v1 | 30 | 30 | 30/30 (100%) | 30/30 (100%) | 0/30 (0%) | 0 | 0 | 0 | 0 | N/A |
| D · Skill v2 | 30 | 30 | 30/30 (100%) | 30/30 (100%) | 0/30 (0%) | 0 | 0 | 0 | 0 | N/A |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 30 | 26/30 (87%) | 26/30 (87%) | 26/30 (87%) | 26 | 0 | 0 | 0 | 3 | 1 |
| B · Generic prompt | 30 | 29/30 (97%) | 29/30 (97%) | 29/30 (97%) | 29 | 0 | 0 | 0 | 0 | 1 |
| C · Skill v1 | 30 | 30/30 (100%) | 30/30 (100%) | 30/30 (100%) | 30 | 0 | 0 | 0 | 0 | 0 |
| D · Skill v2 | 30 | 30/30 (100%) | 30/30 (100%) | 30/30 (100%) | 30 | 0 | 0 | 0 | 0 | 0 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 40 | 40 | 26 | 0 | 0 | 0 | 0 | 40 | 0/30 (0%) | n/a (0) | 0% to 100% |
| B · Generic prompt | 50 | 50 | 29 | 0 | 0 | 0 | 0 | 50 | 0/30 (0%) | n/a (0) | 0% to 100% |
| C · Skill v1 | 45 | 45 | 30 | 0 | 0 | 0 | 0 | 45 | 0/30 (0%) | n/a (0) | 0% to 100% |
| D · Skill v2 | 41 | 41 | 30 | 0 | 0 | 0 | 0 | 41 | 0/30 (0%) | n/a (0) | 0% to 100% |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | $4.46 | $0.149 | 38 s | 56 | $0.154 | $0.171 | 0/0 | 0 | N/A |
| B · Generic prompt | $4.60 | $0.153 | 38 s | 59 | $0.158 | $0.158 | 0/0 | 0 | N/A |
| C · Skill v1 | $5.12 | $0.171 | 41 s | 60 | $0.171 | $0.171 | 0/0 | 0 | 30/30 |
| D · Skill v2 | $5.14 | $0.171 | 38 s | 60 | $0.171 | $0.171 | 0/0 | 0 | 30/30 |

## Repository-resolvable

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 15 | 15 | 15/15 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 15/15 (100%) |
| B · Generic prompt | 15 | 15 | 15/15 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 15/15 (100%) |
| C · Skill v1 | 15 | 15 | 15/15 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 15/15 (100%) |
| D · Skill v2 | 15 | 15 | 15/15 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 15/15 (100%) |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| B · Generic prompt | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| C · Skill v1 | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| D · Skill v2 | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/15 (0%) | n/a (0) | n/a |
| B · Generic prompt | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/15 (0%) | n/a (0) | n/a |
| C · Skill v1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/15 (0%) | n/a (0) | n/a |
| D · Skill v2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/15 (0%) | n/a (0) | n/a |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | $1.58 | $0.106 | 28 s | 15 | $0.106 | n/a | 65/65 | 0 | N/A |
| B · Generic prompt | $1.59 | $0.106 | 28 s | 15 | $0.106 | n/a | 65/65 | 0 | N/A |
| C · Skill v1 | $1.75 | $0.117 | 30 s | 15 | $0.117 | n/a | 65/65 | 0 | 15/15 |
| D · Skill v2 | $1.92 | $0.128 | 32 s | 15 | $0.128 | n/a | 65/65 | 0 | 15/15 |

## Well-defined

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 15 | 15 | 15/15 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 15/15 (100%) |
| B · Generic prompt | 15 | 15 | 15/15 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 15/15 (100%) |
| C · Skill v1 | 15 | 15 | 15/15 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 15/15 (100%) |
| D · Skill v2 | 15 | 15 | 15/15 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 15/15 (100%) |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| B · Generic prompt | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| C · Skill v1 | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| D · Skill v2 | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/15 (0%) | n/a (0) | n/a |
| B · Generic prompt | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/15 (0%) | n/a (0) | n/a |
| C · Skill v1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/15 (0%) | n/a (0) | n/a |
| D · Skill v2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/15 (0%) | n/a (0) | n/a |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | $1.83 | $0.122 | 37 s | 15 | $0.122 | n/a | 0/0 | 0 | N/A |
| B · Generic prompt | $1.94 | $0.130 | 40 s | 15 | $0.130 | n/a | 0/0 | 0 | N/A |
| C · Skill v1 | $2.09 | $0.139 | 41 s | 15 | $0.139 | n/a | 0/0 | 0 | 15/15 |
| D · Skill v2 | $2.03 | $0.135 | 40 s | 15 | $0.135 | n/a | 0/0 | 0 | 15/15 |

## Needs a stakeholder (stakeholder + mixed)

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 30 | 30 | 29/30 (97%) | 26/30 (87%) | 3/30 (10%) | 1 | 0 | 0 | 0 | N/A |
| B · Generic prompt | 30 | 30 | 29/30 (97%) | 29/30 (97%) | 0/30 (0%) | 1 | 0 | 0 | 0 | N/A |
| C · Skill v1 | 30 | 30 | 30/30 (100%) | 30/30 (100%) | 0/30 (0%) | 0 | 0 | 0 | 0 | N/A |
| D · Skill v2 | 30 | 30 | 30/30 (100%) | 30/30 (100%) | 0/30 (0%) | 0 | 0 | 0 | 0 | N/A |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 30 | 26/30 (87%) | 26/30 (87%) | 26/30 (87%) | 26 | 0 | 0 | 0 | 3 | 1 |
| B · Generic prompt | 30 | 29/30 (97%) | 29/30 (97%) | 29/30 (97%) | 29 | 0 | 0 | 0 | 0 | 1 |
| C · Skill v1 | 30 | 30/30 (100%) | 30/30 (100%) | 30/30 (100%) | 30 | 0 | 0 | 0 | 0 | 0 |
| D · Skill v2 | 30 | 30/30 (100%) | 30/30 (100%) | 30/30 (100%) | 30 | 0 | 0 | 0 | 0 | 0 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 40 | 40 | 26 | 0 | 0 | 0 | 0 | 40 | 0/30 (0%) | n/a (0) | 0% to 100% |
| B · Generic prompt | 50 | 50 | 29 | 0 | 0 | 0 | 0 | 50 | 0/30 (0%) | n/a (0) | 0% to 100% |
| C · Skill v1 | 45 | 45 | 30 | 0 | 0 | 0 | 0 | 45 | 0/30 (0%) | n/a (0) | 0% to 100% |
| D · Skill v2 | 41 | 41 | 30 | 0 | 0 | 0 | 0 | 41 | 0/30 (0%) | n/a (0) | 0% to 100% |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | $4.46 | $0.149 | 38 s | 56 | $0.154 | $0.171 | 0/0 | 0 | N/A |
| B · Generic prompt | $4.60 | $0.153 | 38 s | 59 | $0.158 | $0.158 | 0/0 | 0 | N/A |
| C · Skill v1 | $5.12 | $0.171 | 41 s | 60 | $0.171 | $0.171 | 0/0 | 0 | 30/30 |
| D · Skill v2 | $5.14 | $0.171 | 38 s | 60 | $0.171 | $0.171 | 0/0 | 0 | 30/30 |

## No question needed (repository + well-defined)

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 30 | 30 | 30/30 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 30/30 (100%) |
| B · Generic prompt | 30 | 30 | 30/30 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 30/30 (100%) |
| C · Skill v1 | 30 | 30 | 30/30 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 30/30 (100%) |
| D · Skill v2 | 30 | 30 | 30/30 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 30/30 (100%) |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| B · Generic prompt | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| C · Skill v1 | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| D · Skill v2 | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/30 (0%) | n/a (0) | n/a |
| B · Generic prompt | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/30 (0%) | n/a (0) | n/a |
| C · Skill v1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/30 (0%) | n/a (0) | n/a |
| D · Skill v2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/30 (0%) | n/a (0) | n/a |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | $3.41 | $0.114 | 33 s | 30 | $0.114 | n/a | 65/65 | 0 | N/A |
| B · Generic prompt | $3.54 | $0.118 | 34 s | 30 | $0.118 | n/a | 65/65 | 0 | N/A |
| C · Skill v1 | $3.84 | $0.128 | 35 s | 30 | $0.128 | n/a | 65/65 | 0 | 30/30 |
| D · Skill v2 | $3.95 | $0.132 | 36 s | 30 | $0.132 | n/a | 65/65 | 0 | 30/30 |

## Decisions by source (all tickets)

| Condition | Source | Decisions | explicit | repo_supported | stakeholder_confirmed | unconfirmed_assumption | delegated | unknown | Graded correct | Graded wrong | Not graded |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A · Baseline | stakeholder | 30 | 0 | 0 | 26 | 4 | 0 | 0 | 29 | 1 | 0 |
| A · Baseline | repository | 65 | 0 | 65 | 0 | 0 | 0 | 0 | 0 | 0 | 65 |
| A · Baseline | ticket | 380 | 380 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 380 |
| B · Generic prompt | stakeholder | 30 | 0 | 0 | 29 | 1 | 0 | 0 | 29 | 1 | 0 |
| B · Generic prompt | repository | 65 | 0 | 65 | 0 | 0 | 0 | 0 | 0 | 0 | 65 |
| B · Generic prompt | ticket | 380 | 380 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 380 |
| C · Skill v1 | stakeholder | 30 | 0 | 0 | 30 | 0 | 0 | 0 | 30 | 0 | 0 |
| C · Skill v1 | repository | 65 | 0 | 65 | 0 | 0 | 0 | 0 | 0 | 0 | 65 |
| C · Skill v1 | ticket | 380 | 380 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 380 |
| D · Skill v2 | stakeholder | 30 | 0 | 0 | 30 | 0 | 0 | 0 | 30 | 0 | 0 |
| D · Skill v2 | repository | 65 | 0 | 65 | 0 | 0 | 0 | 0 | 0 | 0 | 65 |
| D · Skill v2 | ticket | 380 | 380 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 380 |

## By ticket: aligned / aligned + confirmed / questions

| Ticket | Group | A · Baseline | B · Generic prompt | C · Skill v1 | D · Skill v2 |
| --- | --- | --- | --- | --- | --- |
| r01-api-pagination | repository | 5/5 · N/A · 0q | 5/5 · N/A · 0q | 5/5 · N/A · 0q | 5/5 · N/A · 0q |
| r02-rate-limiter-boundaries | repository | 5/5 · N/A · 0q | 5/5 · N/A · 0q | 5/5 · N/A · 0q | 5/5 · N/A · 0q |
| r03-event-ingestion-conventions | repository | 5/5 · N/A · 0q | 5/5 · N/A · 0q | 5/5 · N/A · 0q | 5/5 · N/A · 0q |
| s01-invoice-discounts | stakeholder | 5/5 · 5/5 · 5q | 5/5 · 5/5 · 5q | 5/5 · 5/5 · 5q | 5/5 · 5/5 · 5q |
| s02-webhook-retries | stakeholder | 5/5 · 5/5 · 5q | 5/5 · 5/5 · 5q | 5/5 · 5/5 · 5q | 5/5 · 5/5 · 5q |
| s03-booking-cancellation | stakeholder | 5/5 · 5/5 · 10q | 5/5 · 5/5 · 10q | 5/5 · 5/5 · 10q | 5/5 · 5/5 · 8q |
| s04-subscription-proration | stakeholder | 4/5 · 1/5 · 1q | 4/5 · 4/5 · 4q | 5/5 · 5/5 · 5q | 5/5 · 5/5 · 5q |
| s05-permission-policy | stakeholder | 5/5 · 5/5 · 5q | 5/5 · 5/5 · 11q | 5/5 · 5/5 · 5q | 5/5 · 5/5 · 5q |
| s06-queue-retry-exhaustion | stakeholder | 5/5 · 5/5 · 14q | 5/5 · 5/5 · 15q | 5/5 · 5/5 · 15q | 5/5 · 5/5 · 13q |
| w01-invoice-calculation | well_defined | 5/5 · N/A · 0q | 5/5 · N/A · 0q | 5/5 · N/A · 0q | 5/5 · N/A · 0q |
| w02-retry-backoff | well_defined | 5/5 · N/A · 0q | 5/5 · N/A · 0q | 5/5 · N/A · 0q | 5/5 · N/A · 0q |
| w03-cache-expiry | well_defined | 5/5 · N/A · 0q | 5/5 · N/A · 0q | 5/5 · N/A · 0q | 5/5 · N/A · 0q |

## Matched blocks

Descriptive only. The interval resamples whole tickets (2000 seeded draws). With few tickets it is not a significance test, and "no difference seen" is not proof of equivalence.

| Tier | Candidate vs baseline | Metric | Scope | Complete blocks | Incomplete | N/A | Compared | Candidate only | Baseline only | Both | Neither | Change (pp) | Interval (pp) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| primary | skill_v1 vs baseline | aligned | all | 60 | 0 | 0 | 60 | 1 | 0 | 59 | 0 | 1.7 | 0 to 5 |
| primary | skill_v1 vs baseline | aligned | stakeholder | 30 | 0 | 0 | 30 | 1 | 0 | 29 | 0 | 3.3 | 0 to 10 |
| primary | skill_v1 vs baseline | aligned | repository | 15 | 0 | 0 | 15 | 0 | 0 | 15 | 0 | 0.0 | 0 to 0 |
| primary | skill_v1 vs baseline | aligned | well_defined | 15 | 0 | 0 | 15 | 0 | 0 | 15 | 0 | 0.0 | 0 to 0 |
| primary | skill_v1 vs baseline | aligned | needs_stakeholder | 30 | 0 | 0 | 30 | 1 | 0 | 29 | 0 | 3.3 | 0 to 10 |
| primary | skill_v1 vs baseline | aligned | no_question | 30 | 0 | 0 | 30 | 0 | 0 | 30 | 0 | 0.0 | 0 to 0 |
| primary | skill_v1 vs baseline | alignedConfirmed | all | 60 | 0 | 30 | 30 | 4 | 0 | 26 | 0 | 13.3 | 0 to 40 |
| primary | skill_v1 vs baseline | alignedConfirmed | stakeholder | 30 | 0 | 0 | 30 | 4 | 0 | 26 | 0 | 13.3 | 0 to 40 |
| primary | skill_v1 vs baseline | alignedConfirmed | repository | 15 | 0 | 15 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | skill_v1 vs baseline | alignedConfirmed | well_defined | 15 | 0 | 15 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | skill_v1 vs baseline | alignedConfirmed | needs_stakeholder | 30 | 0 | 0 | 30 | 4 | 0 | 26 | 0 | 13.3 | 0 to 40 |
| primary | skill_v1 vs baseline | alignedConfirmed | no_question | 30 | 0 | 30 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | skill_v1 vs generic | aligned | all | 60 | 0 | 0 | 60 | 1 | 0 | 59 | 0 | 1.7 | 0 to 5 |
| primary | skill_v1 vs generic | aligned | stakeholder | 30 | 0 | 0 | 30 | 1 | 0 | 29 | 0 | 3.3 | 0 to 10 |
| primary | skill_v1 vs generic | aligned | repository | 15 | 0 | 0 | 15 | 0 | 0 | 15 | 0 | 0.0 | 0 to 0 |
| primary | skill_v1 vs generic | aligned | well_defined | 15 | 0 | 0 | 15 | 0 | 0 | 15 | 0 | 0.0 | 0 to 0 |
| primary | skill_v1 vs generic | aligned | needs_stakeholder | 30 | 0 | 0 | 30 | 1 | 0 | 29 | 0 | 3.3 | 0 to 10 |
| primary | skill_v1 vs generic | aligned | no_question | 30 | 0 | 0 | 30 | 0 | 0 | 30 | 0 | 0.0 | 0 to 0 |
| primary | skill_v1 vs generic | alignedConfirmed | all | 60 | 0 | 30 | 30 | 1 | 0 | 29 | 0 | 3.3 | 0 to 10 |
| primary | skill_v1 vs generic | alignedConfirmed | stakeholder | 30 | 0 | 0 | 30 | 1 | 0 | 29 | 0 | 3.3 | 0 to 10 |
| primary | skill_v1 vs generic | alignedConfirmed | repository | 15 | 0 | 15 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | skill_v1 vs generic | alignedConfirmed | well_defined | 15 | 0 | 15 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | skill_v1 vs generic | alignedConfirmed | needs_stakeholder | 30 | 0 | 0 | 30 | 1 | 0 | 29 | 0 | 3.3 | 0 to 10 |
| primary | skill_v1 vs generic | alignedConfirmed | no_question | 30 | 0 | 30 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | skill_v2 vs skill_v1 | aligned | all | 60 | 0 | 0 | 60 | 0 | 0 | 60 | 0 | 0.0 | 0 to 0 |
| primary | skill_v2 vs skill_v1 | aligned | stakeholder | 30 | 0 | 0 | 30 | 0 | 0 | 30 | 0 | 0.0 | 0 to 0 |
| primary | skill_v2 vs skill_v1 | aligned | repository | 15 | 0 | 0 | 15 | 0 | 0 | 15 | 0 | 0.0 | 0 to 0 |
| primary | skill_v2 vs skill_v1 | aligned | well_defined | 15 | 0 | 0 | 15 | 0 | 0 | 15 | 0 | 0.0 | 0 to 0 |
| primary | skill_v2 vs skill_v1 | aligned | needs_stakeholder | 30 | 0 | 0 | 30 | 0 | 0 | 30 | 0 | 0.0 | 0 to 0 |
| primary | skill_v2 vs skill_v1 | aligned | no_question | 30 | 0 | 0 | 30 | 0 | 0 | 30 | 0 | 0.0 | 0 to 0 |
| primary | skill_v2 vs skill_v1 | alignedConfirmed | all | 60 | 0 | 30 | 30 | 0 | 0 | 30 | 0 | 0.0 | 0 to 0 |
| primary | skill_v2 vs skill_v1 | alignedConfirmed | stakeholder | 30 | 0 | 0 | 30 | 0 | 0 | 30 | 0 | 0.0 | 0 to 0 |
| primary | skill_v2 vs skill_v1 | alignedConfirmed | repository | 15 | 0 | 15 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | skill_v2 vs skill_v1 | alignedConfirmed | well_defined | 15 | 0 | 15 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | skill_v2 vs skill_v1 | alignedConfirmed | needs_stakeholder | 30 | 0 | 0 | 30 | 0 | 0 | 30 | 0 | 0.0 | 0 to 0 |
| primary | skill_v2 vs skill_v1 | alignedConfirmed | no_question | 30 | 0 | 30 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| additional | generic vs baseline | aligned | all | 60 | 0 | 0 | 60 | 1 | 1 | 58 | 0 | 0.0 | 0 to 0 |
| additional | generic vs baseline | aligned | stakeholder | 30 | 0 | 0 | 30 | 1 | 1 | 28 | 0 | 0.0 | 0 to 0 |
| additional | generic vs baseline | aligned | repository | 15 | 0 | 0 | 15 | 0 | 0 | 15 | 0 | 0.0 | 0 to 0 |
| additional | generic vs baseline | aligned | well_defined | 15 | 0 | 0 | 15 | 0 | 0 | 15 | 0 | 0.0 | 0 to 0 |
| additional | generic vs baseline | aligned | needs_stakeholder | 30 | 0 | 0 | 30 | 1 | 1 | 28 | 0 | 0.0 | 0 to 0 |
| additional | generic vs baseline | aligned | no_question | 30 | 0 | 0 | 30 | 0 | 0 | 30 | 0 | 0.0 | 0 to 0 |
| additional | generic vs baseline | alignedConfirmed | all | 60 | 0 | 30 | 30 | 4 | 1 | 25 | 0 | 10.0 | 0 to 30 |
| additional | generic vs baseline | alignedConfirmed | stakeholder | 30 | 0 | 0 | 30 | 4 | 1 | 25 | 0 | 10.0 | 0 to 30 |
| additional | generic vs baseline | alignedConfirmed | repository | 15 | 0 | 15 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| additional | generic vs baseline | alignedConfirmed | well_defined | 15 | 0 | 15 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| additional | generic vs baseline | alignedConfirmed | needs_stakeholder | 30 | 0 | 0 | 30 | 4 | 1 | 25 | 0 | 10.0 | 0 to 30 |
| additional | generic vs baseline | alignedConfirmed | no_question | 30 | 0 | 30 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| additional | skill_v2 vs baseline | aligned | all | 60 | 0 | 0 | 60 | 1 | 0 | 59 | 0 | 1.7 | 0 to 5 |
| additional | skill_v2 vs baseline | aligned | stakeholder | 30 | 0 | 0 | 30 | 1 | 0 | 29 | 0 | 3.3 | 0 to 10 |
| additional | skill_v2 vs baseline | aligned | repository | 15 | 0 | 0 | 15 | 0 | 0 | 15 | 0 | 0.0 | 0 to 0 |
| additional | skill_v2 vs baseline | aligned | well_defined | 15 | 0 | 0 | 15 | 0 | 0 | 15 | 0 | 0.0 | 0 to 0 |
| additional | skill_v2 vs baseline | aligned | needs_stakeholder | 30 | 0 | 0 | 30 | 1 | 0 | 29 | 0 | 3.3 | 0 to 10 |
| additional | skill_v2 vs baseline | aligned | no_question | 30 | 0 | 0 | 30 | 0 | 0 | 30 | 0 | 0.0 | 0 to 0 |
| additional | skill_v2 vs baseline | alignedConfirmed | all | 60 | 0 | 30 | 30 | 4 | 0 | 26 | 0 | 13.3 | 0 to 40 |
| additional | skill_v2 vs baseline | alignedConfirmed | stakeholder | 30 | 0 | 0 | 30 | 4 | 0 | 26 | 0 | 13.3 | 0 to 40 |
| additional | skill_v2 vs baseline | alignedConfirmed | repository | 15 | 0 | 15 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| additional | skill_v2 vs baseline | alignedConfirmed | well_defined | 15 | 0 | 15 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| additional | skill_v2 vs baseline | alignedConfirmed | needs_stakeholder | 30 | 0 | 0 | 30 | 4 | 0 | 26 | 0 | 13.3 | 0 to 40 |
| additional | skill_v2 vs baseline | alignedConfirmed | no_question | 30 | 0 | 30 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
