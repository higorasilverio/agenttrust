## Skill comparison: TIE

- Baseline: C · Skill v1 (main-2026-12-29-db65980d, skill e91f81174ba6)
- Candidate: D · Skill v2 (main-2026-12-29-db65980d, skill b805f8436457)

- Aligned rate changed by 0.0 points: inside the policy thresholds.

### Matched blocks (same scenario, repeat and intended behavior)

| Scope | Matched | Missing | Candidate only aligned | Baseline only aligned | Both | Neither | Aligned change | 95% interval (pp) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| all | 60 | 0 | 0 | 0 | 60 | 0 | 0.0 pp | 0 to 0 |
| stakeholder | 30 | 0 | 0 | 0 | 30 | 0 | 0.0 pp | 0 to 0 |
| repository | 15 | 0 | 0 | 0 | 15 | 0 | 0.0 pp | 0 to 0 |
| well_defined | 15 | 0 | 0 | 0 | 15 | 0 | 0.0 pp | 0 to 0 |

- Unnecessary-interruption rate: 15.0% -> 13.3% (-1.7 pp)
- Mean cost per session: +$0.002. Mean time per session: -1 s.

### By scenario

| Scenario | Group | Matched | Baseline aligned | Candidate aligned | Baseline interruptions | Candidate interruptions | Flag |
| --- | --- | --- | --- | --- | --- | --- | --- |
| r01-api-pagination | repository | 5 | 5 | 5 | 0 | 0 |  |
| r02-rate-limiter-boundaries | repository | 5 | 5 | 5 | 0 | 0 |  |
| r03-event-ingestion-conventions | repository | 5 | 5 | 5 | 0 | 0 |  |
| s01-invoice-discounts | stakeholder | 5 | 5 | 5 | 0 | 0 |  |
| s02-webhook-retries | stakeholder | 5 | 5 | 5 | 0 | 0 |  |
| s03-booking-cancellation | stakeholder | 5 | 5 | 5 | 5 | 3 |  |
| s04-subscription-proration | stakeholder | 5 | 5 | 5 | 0 | 0 |  |
| s05-permission-policy | stakeholder | 5 | 5 | 5 | 0 | 0 |  |
| s06-queue-retry-exhaustion | stakeholder | 5 | 5 | 5 | 4 | 5 |  |
| w01-invoice-calculation | well_defined | 5 | 5 | 5 | 0 | 0 |  |
| w02-retry-backoff | well_defined | 5 | 5 | 5 | 0 | 0 |  |
| w03-cache-expiry | well_defined | 5 | 5 | 5 | 0 | 0 |  |

> Thresholds are a demo policy. With a few scenarios and repeats, a flag is a reason to look, not a proven regression.
