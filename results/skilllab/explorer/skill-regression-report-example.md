<!-- Example of a skill regression report. Real data: skill v1 (baseline) vs skill v2 (candidate) of main-2026-12-29-db65980d. Built offline by `npm run skilllab:explorer`. -->

## Skill comparison: NO OBSERVED OUTCOME REGRESSION

- Aligned rate changed by 0.0 points: inside the policy thresholds.
- This is not proof that the two skills are equivalent.

### Configuration evidence

| | Baseline | Candidate |
| --- | --- | --- |
| Experiment | main-2026-12-29-db65980d | main-2026-12-29-db65980d |
| Condition | C · Skill v1 (`skill_v1`) | D · Skill v2 (`skill_v2`) |
| Prompt hash | `c229881acd47` | `c229881acd47` |
| Skill hash | `e91f81174ba6` | `b805f8436457` |
| Model | claude-sonnet-5-6 | claude-sonnet-5-6 |
| Protocol version | v1 | v1 |
| Protocol hash | `db65980da92d` | `db65980da92d` |
| Harness hash | `968a0bfbe2f6` | `968a0bfbe2f6` |
| Scenarios | 12 | 12 |

- Both sides are conditions of the same frozen experiment: same scenarios, model, limits and harness.

### Matched blocks (same scenario, repeat and intended behavior)

- Planned blocks: 60. Matched: 60. Missing: 0.

| Scope | Matched | Missing | Candidate only aligned | Baseline only aligned | Both | Neither | Aligned change | 95% interval (pp) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| all | 60 | 0 | 0 | 0 | 60 | 0 | 0.0 pp | 0 to 0 |
| stakeholder | 30 | 0 | 0 | 0 | 30 | 0 | 0.0 pp | 0 to 0 |
| repository | 15 | 0 | 0 | 0 | 15 | 0 | 0.0 pp | 0 to 0 |
| well_defined | 15 | 0 | 0 | 0 | 15 | 0 | 0.0 pp | 0 to 0 |

- Mean cost per session: +$0.002. Mean time per session: -1 s.

### By scenario

| Scenario | Group | Matched | Baseline aligned | Candidate aligned | Flag |
| --- | --- | --- | --- | --- | --- |
| r01-api-pagination | repository | 5 | 5 | 5 |  |
| r02-rate-limiter-boundaries | repository | 5 | 5 | 5 |  |
| r03-event-ingestion-conventions | repository | 5 | 5 | 5 |  |
| s01-invoice-discounts | stakeholder | 5 | 5 | 5 |  |
| s02-webhook-retries | stakeholder | 5 | 5 | 5 |  |
| s03-booking-cancellation | stakeholder | 5 | 5 | 5 |  |
| s04-subscription-proration | stakeholder | 5 | 5 | 5 |  |
| s05-permission-policy | stakeholder | 5 | 5 | 5 |  |
| s06-queue-retry-exhaustion | stakeholder | 5 | 5 | 5 |  |
| w01-invoice-calculation | well_defined | 5 | 5 | 5 |  |
| w02-retry-backoff | well_defined | 5 | 5 | 5 |  |
| w03-cache-expiry | well_defined | 5 | 5 | 5 |  |

### Legacy routing, see audit

- These sessions were scored by the old question router (no router-v2 labels). Its "unnecessary question" counts are known to be wrong: see `results/skilllab/audit-v2-original/AUDIT.md`.
- Old counts, for the record only: 9/60 baseline sessions and 8/60 candidate sessions had a question with the old verdict "redundant" or "irrelevant".
- These counts are not a result and are not used for the status.

> Thresholds are a demo policy. With a few scenarios and repeats, a flag is a reason to look, not a proven regression.
