# Billing

## Plans

| Plan | Price per period | Seats |
| --- | --- | --- |
| `basic` | 12.00 | 3 |
| `team` | 30.00 | 10 |
| `business` | 90.00 | 50 |

The numbers live in `src/plans.ts`. Seats are checked by the account service, not here.

## Days and periods

Billing counts in whole days. A day number is the number of days since 1970-01-01 (UTC). `dayNumber` turns an ISO date into a day number.

A subscription is paid in advance, one period at a time. `periodStart` is the first day of the period. `periodEnd` is the first day of the next period, so it is not part of the current one.
Most periods are 30 days long. Some older contracts have other lengths.

## Renewal

A nightly job calls `renew` for every subscription whose period is over. `renew` charges the next period and moves the period forward.
A subscription with status `ending` is not charged again. `renew` sets it to `ended`.

## Pending plan

`pendingPlanId` holds a plan that takes over at the next renewal. Support sets it by hand today, for example when a customer agrees a new plan on the phone. `renew` applies it and clears it.

## Cooling-off

Customers can change their mind. A cancellation inside the cooling-off window ends the subscription at once and gives the period price back. The length of the window is `COOLING_OFF_DAYS` in `src/policy.ts`. Legal owns this number.

## Failed payments

When a charge fails, the payment service tries again every `DUNNING_RETRY_DAYS` days. Nothing in this module deals with it.
