# Ticket: refund on subscription cancellation

Today a customer who cancels in the middle of a billing period gets nothing back, and support refunds by hand. Finance wants an automatic refund for the unused part of the period, in proportion to the plan price.

Please implement `prorateRefundCents(plan, periodStart, periodEnd, cancelAt)` in `src/index.ts`.

- `plan.priceCents` is the price paid for the whole period. It must be a whole number, 0 or more.
- `periodStart`, `periodEnd` and `cancelAt` are epoch milliseconds. Billing periods always start and end at midnight UTC: `periodStart` and `periodEnd` must be whole multiples of 86,400,000, and `periodEnd` must be after `periodStart`.
- `cancelAt` must be a whole number from `periodStart` to `periodEnd` (both allowed). A customer can cancel at any moment.
- Any input that breaks these rules throws a `RangeError`.
- The refund is `priceCents` times the unused share of the period, rounded down to whole cents. It is never negative and never more than `priceCents`.
- Cancelling exactly at `periodEnd` refunds 0.
- The function is pure. It does not read the clock and it knows no time zone other than UTC.

The types in `src/index.ts` have the details.
