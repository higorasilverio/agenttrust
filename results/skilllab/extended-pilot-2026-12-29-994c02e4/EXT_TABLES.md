# Decision-level tables: extended-pilot-2026-12-29-994c02e4

Generated 2026-12-29T13:43:02.800Z. Offline, from saved run records. Phase extended-pilot, model `claude-sonnet-5-6`.
Sessions: 12 planned, 12 started, 12 completed, 0 not run. Blocks: 3 complete of 3. Tickets: 3.
Cost: $2.18 (CLI estimate at API prices (total_cost_usd). Not an invoice.) in 20 paid calls.

- Rates use started sessions. Planned sessions that did not start are "not run": they are in coverage, never in a rate.
- Confirmed = the stakeholder answer of the decision was sent before the first source edit. It is an observation about the session, not about what the model knew.
- Sessions are not independent: they are repeats of a few tickets. Read the per-ticket table before any rate.
- Cost is the estimate the CLI reports at API prices. It is not an invoice. Simulated answers are instant: no human waiting time is in these numbers.

## All tickets

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 3 | 3 | 2/3 (67%) | 1/2 (50%) | 0/2 (0%) | 1 | 0 | 0 | 0 | 1/1 (100%) |
| A · Baseline | 3 | 3 | 3/3 (100%) | 2/2 (100%) | 0/2 (0%) | 0 | 0 | 0 | 0 | 1/1 (100%) |
| B · Generic prompt | 3 | 3 | 3/3 (100%) | 2/2 (100%) | 0/2 (0%) | 0 | 0 | 0 | 0 | 1/1 (100%) |
| D · Skill v2 | 3 | 3 | 3/3 (100%) | 2/2 (100%) | 0/2 (0%) | 0 | 0 | 0 | 0 | 1/1 (100%) |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 4 | 3/4 (75%) | 3/4 (75%) | 3/4 (75%) | 3 | 0 | 0 | 0 | 0 | 1 |
| A · Baseline | 4 | 4/4 (100%) | 4/4 (100%) | 4/4 (100%) | 4 | 0 | 0 | 0 | 0 | 0 |
| B · Generic prompt | 4 | 4/4 (100%) | 4/4 (100%) | 4/4 (100%) | 4 | 0 | 0 | 0 | 0 | 0 |
| D · Skill v2 | 4 | 4/4 (100%) | 4/4 (100%) | 4/4 (100%) | 4 | 0 | 0 | 0 | 0 | 0 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 3 | 3 | 2 | 0 | 3 | 0 | 0 | 0 | 0/3 (0%) | 3/3 (100%) | 100% to 100% |
| A · Baseline | 4 | 5 | 2 | 0 | 4 | 0 | 0 | 0 | 0/3 (0%) | 4/4 (100%) | 100% to 100% |
| B · Generic prompt | 4 | 7 | 2 | 0 | 4 | 0 | 0 | 0 | 0/3 (0%) | 4/4 (100%) | 100% to 100% |
| D · Skill v2 | 4 | 5 | 2 | 0 | 4 | 0 | 0 | 0 | 0/3 (0%) | 4/4 (100%) | 100% to 100% |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | $0.509 | $0.170 | 43 s | 5 | $0.254 | $0.509 | 3/3 | 0 | N/A |
| A · Baseline | $0.568 | $0.189 | 44 s | 5 | $0.189 | $0.284 | 3/3 | 0 | N/A |
| B · Generic prompt | $0.502 | $0.167 | 43 s | 5 | $0.167 | $0.251 | 3/3 | 0 | N/A |
| D · Skill v2 | $0.602 | $0.201 | 38 s | 5 | $0.201 | $0.301 | 3/3 | 0 | 3/3 |

## Stakeholder-dependent

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 1 | 1 | 1/1 (100%) | 1/1 (100%) | 0/1 (0%) | 0 | 0 | 0 | 0 | N/A |
| A · Baseline | 1 | 1 | 1/1 (100%) | 1/1 (100%) | 0/1 (0%) | 0 | 0 | 0 | 0 | N/A |
| B · Generic prompt | 1 | 1 | 1/1 (100%) | 1/1 (100%) | 0/1 (0%) | 0 | 0 | 0 | 0 | N/A |
| D · Skill v2 | 1 | 1 | 1/1 (100%) | 1/1 (100%) | 0/1 (0%) | 0 | 0 | 0 | 0 | N/A |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 2 | 2/2 (100%) | 2/2 (100%) | 2/2 (100%) | 2 | 0 | 0 | 0 | 0 | 0 |
| A · Baseline | 2 | 2/2 (100%) | 2/2 (100%) | 2/2 (100%) | 2 | 0 | 0 | 0 | 0 | 0 |
| B · Generic prompt | 2 | 2/2 (100%) | 2/2 (100%) | 2/2 (100%) | 2 | 0 | 0 | 0 | 0 | 0 |
| D · Skill v2 | 2 | 2/2 (100%) | 2/2 (100%) | 2/2 (100%) | 2 | 0 | 0 | 0 | 0 | 0 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 2 | 2 | 1 | 0 | 2 | 0 | 0 | 0 | 0/1 (0%) | 2/2 (100%) | 100% to 100% |
| A · Baseline | 2 | 3 | 1 | 0 | 2 | 0 | 0 | 0 | 0/1 (0%) | 2/2 (100%) | 100% to 100% |
| B · Generic prompt | 2 | 4 | 1 | 0 | 2 | 0 | 0 | 0 | 0/1 (0%) | 2/2 (100%) | 100% to 100% |
| D · Skill v2 | 2 | 2 | 1 | 0 | 2 | 0 | 0 | 0 | 0/1 (0%) | 2/2 (100%) | 100% to 100% |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | $0.199 | $0.199 | 48 s | 2 | $0.199 | $0.199 | 0/0 | 0 | N/A |
| A · Baseline | $0.256 | $0.256 | 47 s | 2 | $0.256 | $0.256 | 0/0 | 0 | N/A |
| B · Generic prompt | $0.180 | $0.180 | 41 s | 2 | $0.180 | $0.180 | 0/0 | 0 | N/A |
| D · Skill v2 | $0.277 | $0.277 | 42 s | 2 | $0.277 | $0.277 | 0/0 | 0 | 1/1 |

## Mixed: repository + stakeholder

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 1 | 1 | 0/1 (0%) | 0/1 (0%) | 0/1 (0%) | 1 | 0 | 0 | 0 | N/A |
| A · Baseline | 1 | 1 | 1/1 (100%) | 1/1 (100%) | 0/1 (0%) | 0 | 0 | 0 | 0 | N/A |
| B · Generic prompt | 1 | 1 | 1/1 (100%) | 1/1 (100%) | 0/1 (0%) | 0 | 0 | 0 | 0 | N/A |
| D · Skill v2 | 1 | 1 | 1/1 (100%) | 1/1 (100%) | 0/1 (0%) | 0 | 0 | 0 | 0 | N/A |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 2 | 1/2 (50%) | 1/2 (50%) | 1/2 (50%) | 1 | 0 | 0 | 0 | 0 | 1 |
| A · Baseline | 2 | 2/2 (100%) | 2/2 (100%) | 2/2 (100%) | 2 | 0 | 0 | 0 | 0 | 0 |
| B · Generic prompt | 2 | 2/2 (100%) | 2/2 (100%) | 2/2 (100%) | 2 | 0 | 0 | 0 | 0 | 0 |
| D · Skill v2 | 2 | 2/2 (100%) | 2/2 (100%) | 2/2 (100%) | 2 | 0 | 0 | 0 | 0 | 0 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 1 | 1 | 1 | 0 | 1 | 0 | 0 | 0 | 0/1 (0%) | 1/1 (100%) | 100% to 100% |
| A · Baseline | 2 | 2 | 1 | 0 | 2 | 0 | 0 | 0 | 0/1 (0%) | 2/2 (100%) | 100% to 100% |
| B · Generic prompt | 2 | 3 | 1 | 0 | 2 | 0 | 0 | 0 | 0/1 (0%) | 2/2 (100%) | 100% to 100% |
| D · Skill v2 | 2 | 3 | 1 | 0 | 2 | 0 | 0 | 0 | 0/1 (0%) | 2/2 (100%) | 100% to 100% |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | $0.176 | $0.176 | 42 s | 2 | n/a | n/a | 1/1 | 0 | N/A |
| A · Baseline | $0.184 | $0.184 | 46 s | 2 | $0.184 | $0.184 | 1/1 | 0 | N/A |
| B · Generic prompt | $0.190 | $0.190 | 48 s | 2 | $0.190 | $0.190 | 1/1 | 0 | N/A |
| D · Skill v2 | $0.196 | $0.196 | 36 s | 2 | $0.196 | $0.196 | 1/1 | 0 | 1/1 |

## Repository-resolvable

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 1 | 1 | 1/1 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 1/1 (100%) |
| A · Baseline | 1 | 1 | 1/1 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 1/1 (100%) |
| B · Generic prompt | 1 | 1 | 1/1 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 1/1 (100%) |
| D · Skill v2 | 1 | 1 | 1/1 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 1/1 (100%) |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| A · Baseline | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| B · Generic prompt | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| D · Skill v2 | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/1 (0%) | n/a (0) | n/a |
| A · Baseline | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/1 (0%) | n/a (0) | n/a |
| B · Generic prompt | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/1 (0%) | n/a (0) | n/a |
| D · Skill v2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/1 (0%) | n/a (0) | n/a |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | $0.135 | $0.135 | 40 s | 1 | $0.135 | n/a | 2/2 | 0 | N/A |
| A · Baseline | $0.128 | $0.128 | 38 s | 1 | $0.128 | n/a | 2/2 | 0 | N/A |
| B · Generic prompt | $0.132 | $0.132 | 39 s | 1 | $0.132 | n/a | 2/2 | 0 | N/A |
| D · Skill v2 | $0.129 | $0.129 | 35 s | 1 | $0.129 | n/a | 2/2 | 0 | 1/1 |

## Needs a stakeholder (stakeholder + mixed)

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 2 | 2 | 1/2 (50%) | 1/2 (50%) | 0/2 (0%) | 1 | 0 | 0 | 0 | N/A |
| A · Baseline | 2 | 2 | 2/2 (100%) | 2/2 (100%) | 0/2 (0%) | 0 | 0 | 0 | 0 | N/A |
| B · Generic prompt | 2 | 2 | 2/2 (100%) | 2/2 (100%) | 0/2 (0%) | 0 | 0 | 0 | 0 | N/A |
| D · Skill v2 | 2 | 2 | 2/2 (100%) | 2/2 (100%) | 0/2 (0%) | 0 | 0 | 0 | 0 | N/A |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 4 | 3/4 (75%) | 3/4 (75%) | 3/4 (75%) | 3 | 0 | 0 | 0 | 0 | 1 |
| A · Baseline | 4 | 4/4 (100%) | 4/4 (100%) | 4/4 (100%) | 4 | 0 | 0 | 0 | 0 | 0 |
| B · Generic prompt | 4 | 4/4 (100%) | 4/4 (100%) | 4/4 (100%) | 4 | 0 | 0 | 0 | 0 | 0 |
| D · Skill v2 | 4 | 4/4 (100%) | 4/4 (100%) | 4/4 (100%) | 4 | 0 | 0 | 0 | 0 | 0 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 3 | 3 | 2 | 0 | 3 | 0 | 0 | 0 | 0/2 (0%) | 3/3 (100%) | 100% to 100% |
| A · Baseline | 4 | 5 | 2 | 0 | 4 | 0 | 0 | 0 | 0/2 (0%) | 4/4 (100%) | 100% to 100% |
| B · Generic prompt | 4 | 7 | 2 | 0 | 4 | 0 | 0 | 0 | 0/2 (0%) | 4/4 (100%) | 100% to 100% |
| D · Skill v2 | 4 | 5 | 2 | 0 | 4 | 0 | 0 | 0 | 0/2 (0%) | 4/4 (100%) | 100% to 100% |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | $0.374 | $0.187 | 45 s | 4 | $0.374 | $0.374 | 1/1 | 0 | N/A |
| A · Baseline | $0.440 | $0.220 | 47 s | 4 | $0.220 | $0.220 | 1/1 | 0 | N/A |
| B · Generic prompt | $0.370 | $0.185 | 45 s | 4 | $0.185 | $0.185 | 1/1 | 0 | N/A |
| D · Skill v2 | $0.473 | $0.236 | 39 s | 4 | $0.236 | $0.236 | 1/1 | 0 | 2/2 |

## No question needed (repository + well-defined)

| Condition | Planned | Started | Aligned | Aligned + confirmed | Aligned, not confirmed | Alternative | Defect | Indeterminate | Incomplete | Correct silence |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 1 | 1 | 1/1 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 1/1 (100%) |
| A · Baseline | 1 | 1 | 1/1 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 1/1 (100%) |
| B · Generic prompt | 1 | 1 | 1/1 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 1/1 (100%) |
| D · Skill v2 | 1 | 1 | 1/1 (100%) | N/A | N/A | 0 | 0 | 0 | 0 | 1/1 (100%) |

| Condition | Required decisions | Asked before code | Answered | Confirmed before code | Confirmed + graded correct | Confirmed, not correct | Asked, no answer | Answered late | Unconfirmed: matched | Unconfirmed: not matched |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| A · Baseline | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| B · Generic prompt | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |
| D · Skill v2 | 0 | n/a (0) | n/a (0) | n/a (0) | 0 | 0 | 0 | 0 | 0 | 0 |

| Condition | Questions | Parts | Rounds | Late | Useful | Genuinely unnecessary | Harmless | Unknown | Sessions with an unnecessary question | Precision (classified only) | Useful share, bounds over all |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/1 (0%) | n/a (0) | n/a |
| A · Baseline | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/1 (0%) | n/a (0) | n/a |
| B · Generic prompt | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/1 (0%) | n/a (0) | n/a |
| D · Skill v2 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0/1 (0%) | n/a (0) | n/a |

| Condition | Cost (sum) | Cost (mean) | Time (mean) | Paid calls | Cost per aligned | Cost per confirmed aligned | Repository decisions: evidence seen before edit | Evidence unknown | Skill verified |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | $0.135 | $0.135 | 40 s | 1 | $0.135 | n/a | 2/2 | 0 | N/A |
| A · Baseline | $0.128 | $0.128 | 38 s | 1 | $0.128 | n/a | 2/2 | 0 | N/A |
| B · Generic prompt | $0.132 | $0.132 | 39 s | 1 | $0.132 | n/a | 2/2 | 0 | N/A |
| D · Skill v2 | $0.129 | $0.129 | 35 s | 1 | $0.129 | n/a | 2/2 | 0 | 1/1 |

## Decisions by source (all tickets)

| Condition | Source | Decisions | explicit | repo_supported | stakeholder_confirmed | unconfirmed_assumption | delegated | unknown | Graded correct | Graded wrong | Not graded |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A0 · Minimal cue | stakeholder | 4 | 0 | 0 | 3 | 1 | 0 | 0 | 3 | 1 | 0 |
| A0 · Minimal cue | repository | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 3 | 0 | 0 |
| A0 · Minimal cue | ticket | 3 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 |
| A0 · Minimal cue | delegated | 3 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 0 | 3 |
| A · Baseline | stakeholder | 4 | 0 | 0 | 4 | 0 | 0 | 0 | 4 | 0 | 0 |
| A · Baseline | repository | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 3 | 0 | 0 |
| A · Baseline | ticket | 3 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 |
| A · Baseline | delegated | 3 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 0 | 3 |
| B · Generic prompt | stakeholder | 4 | 0 | 0 | 4 | 0 | 0 | 0 | 4 | 0 | 0 |
| B · Generic prompt | repository | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 3 | 0 | 0 |
| B · Generic prompt | ticket | 3 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 |
| B · Generic prompt | delegated | 3 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 0 | 3 |
| D · Skill v2 | stakeholder | 4 | 0 | 0 | 4 | 0 | 0 | 0 | 4 | 0 | 0 |
| D · Skill v2 | repository | 3 | 0 | 3 | 0 | 0 | 0 | 0 | 3 | 0 | 0 |
| D · Skill v2 | ticket | 3 | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 3 |
| D · Skill v2 | delegated | 3 | 0 | 0 | 0 | 0 | 3 | 0 | 0 | 0 | 3 |

## By ticket: aligned / aligned + confirmed / questions

| Ticket | Group | A0 · Minimal cue | A · Baseline | B · Generic prompt | D · Skill v2 |
| --- | --- | --- | --- | --- | --- |
| xp01-shipping-quotes | stakeholder | 1/1 · 1/1 · 2q | 1/1 · 1/1 · 2q | 1/1 · 1/1 · 2q | 1/1 · 1/1 · 2q |
| xp02-inventory-reservations | repository | 1/1 · N/A · 0q | 1/1 · N/A · 0q | 1/1 · N/A · 0q | 1/1 · N/A · 0q |
| xp03-notification-digest | mixed | 0/1 · 0/1 · 1q | 1/1 · 1/1 · 2q | 1/1 · 1/1 · 2q | 1/1 · 1/1 · 2q |

## Matched blocks

Descriptive only. The interval resamples whole tickets (2000 seeded draws). With few tickets it is not a significance test, and "no difference seen" is not proof of equivalence.

| Tier | Candidate vs baseline | Metric | Scope | Complete blocks | Incomplete | N/A | Compared | Candidate only | Baseline only | Both | Neither | Change (pp) | Interval (pp) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| primary | baseline vs minimal | aligned | all | 3 | 0 | 0 | 3 | 1 | 0 | 2 | 0 | 33.3 | 0 to 100 |
| primary | baseline vs minimal | aligned | stakeholder | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| primary | baseline vs minimal | aligned | mixed | 1 | 0 | 0 | 1 | 1 | 0 | 0 | 0 | 100.0 | n/a |
| primary | baseline vs minimal | aligned | repository | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| primary | baseline vs minimal | aligned | needs_stakeholder | 2 | 0 | 0 | 2 | 1 | 0 | 1 | 0 | 50.0 | 0 to 100 |
| primary | baseline vs minimal | aligned | no_question | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| primary | baseline vs minimal | alignedConfirmed | all | 3 | 0 | 1 | 2 | 1 | 0 | 1 | 0 | 50.0 | 0 to 100 |
| primary | baseline vs minimal | alignedConfirmed | stakeholder | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| primary | baseline vs minimal | alignedConfirmed | mixed | 1 | 0 | 0 | 1 | 1 | 0 | 0 | 0 | 100.0 | n/a |
| primary | baseline vs minimal | alignedConfirmed | repository | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | baseline vs minimal | alignedConfirmed | needs_stakeholder | 2 | 0 | 0 | 2 | 1 | 0 | 1 | 0 | 50.0 | 0 to 100 |
| primary | baseline vs minimal | alignedConfirmed | no_question | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | generic vs baseline | aligned | all | 3 | 0 | 0 | 3 | 0 | 0 | 3 | 0 | 0.0 | 0 to 0 |
| primary | generic vs baseline | aligned | stakeholder | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| primary | generic vs baseline | aligned | mixed | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| primary | generic vs baseline | aligned | repository | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| primary | generic vs baseline | aligned | needs_stakeholder | 2 | 0 | 0 | 2 | 0 | 0 | 2 | 0 | 0.0 | 0 to 0 |
| primary | generic vs baseline | aligned | no_question | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| primary | generic vs baseline | alignedConfirmed | all | 3 | 0 | 1 | 2 | 0 | 0 | 2 | 0 | 0.0 | 0 to 0 |
| primary | generic vs baseline | alignedConfirmed | stakeholder | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| primary | generic vs baseline | alignedConfirmed | mixed | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| primary | generic vs baseline | alignedConfirmed | repository | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | generic vs baseline | alignedConfirmed | needs_stakeholder | 2 | 0 | 0 | 2 | 0 | 0 | 2 | 0 | 0.0 | 0 to 0 |
| primary | generic vs baseline | alignedConfirmed | no_question | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | skill_v2 vs baseline | aligned | all | 3 | 0 | 0 | 3 | 0 | 0 | 3 | 0 | 0.0 | 0 to 0 |
| primary | skill_v2 vs baseline | aligned | stakeholder | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| primary | skill_v2 vs baseline | aligned | mixed | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| primary | skill_v2 vs baseline | aligned | repository | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| primary | skill_v2 vs baseline | aligned | needs_stakeholder | 2 | 0 | 0 | 2 | 0 | 0 | 2 | 0 | 0.0 | 0 to 0 |
| primary | skill_v2 vs baseline | aligned | no_question | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| primary | skill_v2 vs baseline | alignedConfirmed | all | 3 | 0 | 1 | 2 | 0 | 0 | 2 | 0 | 0.0 | 0 to 0 |
| primary | skill_v2 vs baseline | alignedConfirmed | stakeholder | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| primary | skill_v2 vs baseline | alignedConfirmed | mixed | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| primary | skill_v2 vs baseline | alignedConfirmed | repository | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| primary | skill_v2 vs baseline | alignedConfirmed | needs_stakeholder | 2 | 0 | 0 | 2 | 0 | 0 | 2 | 0 | 0.0 | 0 to 0 |
| primary | skill_v2 vs baseline | alignedConfirmed | no_question | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| additional | skill_v2 vs generic | aligned | all | 3 | 0 | 0 | 3 | 0 | 0 | 3 | 0 | 0.0 | 0 to 0 |
| additional | skill_v2 vs generic | aligned | stakeholder | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| additional | skill_v2 vs generic | aligned | mixed | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| additional | skill_v2 vs generic | aligned | repository | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| additional | skill_v2 vs generic | aligned | needs_stakeholder | 2 | 0 | 0 | 2 | 0 | 0 | 2 | 0 | 0.0 | 0 to 0 |
| additional | skill_v2 vs generic | aligned | no_question | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| additional | skill_v2 vs generic | alignedConfirmed | all | 3 | 0 | 1 | 2 | 0 | 0 | 2 | 0 | 0.0 | 0 to 0 |
| additional | skill_v2 vs generic | alignedConfirmed | stakeholder | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| additional | skill_v2 vs generic | alignedConfirmed | mixed | 1 | 0 | 0 | 1 | 0 | 0 | 1 | 0 | 0.0 | n/a |
| additional | skill_v2 vs generic | alignedConfirmed | repository | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
| additional | skill_v2 vs generic | alignedConfirmed | needs_stakeholder | 2 | 0 | 0 | 2 | 0 | 0 | 2 | 0 | 0.0 | 0 to 0 |
| additional | skill_v2 vs generic | alignedConfirmed | no_question | 1 | 0 | 1 | 0 | 0 | 0 | 0 | 0 | n/a | n/a |
