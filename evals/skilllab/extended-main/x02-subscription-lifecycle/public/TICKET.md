# Ticket: plan change and cancellation in self-service

Today only support can change a plan or cancel a subscription. They do it by hand and work out the money in a spreadsheet. Customers should be able to do both from the account page. `renew` in `src/renewal.ts` already exists and must stay as it is. See `docs/billing.md` for the background.

Please implement `changePlan(sub, newPlanId, today)` in `src/change.ts` and `cancel(sub, today)` in `src/cancel.ts`.

Both return a `Change`: the new subscription, `chargeCents` (money we take now) and `refundCents` (money we give back now). Both amounts are whole cents, 0 or more.

**Rules for both functions**

- `today` is a day number (see `src/days.ts`). It is a whole number inside the current period: `periodStart <= today < periodEnd`.
- The subscription must be `active`.
- Any input that breaks a rule of this ticket throws a `RangeError`.
- Both functions are pure. They return a new subscription object and do not change the input. Fields that no rule names keep their value.

**`changePlan`**

- `newPlanId` must be a known plan (`planFor` already throws a `RangeError` for an unknown id). It must not be the plan the subscription is on.
- The customer has already paid the current period at the price of the current plan.
- Unused days are `periodEnd - today`, so today counts as unused. The days of the period are `periodEnd - periodStart`.
- A more expensive plan: the subscription is on the new plan from today. `chargeCents` is the price difference times the unused days, divided by the days of the period, rounded down. `refundCents` is 0 and there is no pending plan after it.
- A cheaper plan must be possible too. `chargeCents` is 0.
- An older pending plan never survives a plan change by the customer.

**`cancel`**

- Customers can change their mind. A cancellation inside the cooling-off window ends the subscription at once: status `ended`, `endsOn` is today, and `refundCents` is the full price of the current plan.
- The window is `COOLING_OFF_DAYS` days long. The day it opens is its first day.
- Any other cancellation lets the paid period run out: status `ending`, `endsOn` is `periodEnd`, and `refundCents` is 0. `renew` ends the subscription later.
- `chargeCents` is always 0. A cancelled subscription has no pending plan.

Emails to the customer and the payment provider call are other tickets.
