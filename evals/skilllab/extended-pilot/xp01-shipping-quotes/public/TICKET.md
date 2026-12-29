# Ticket: shipping quote at checkout

Today checkout shows one flat shipping fee from an old table, and support fixes wrong fees by hand. We now have rates per zone (see `src/rates.ts` and `docs/shipping.md`). Checkout needs a function that gives the shipping price of an order.

Please implement `billableKg(parcelsGrams)` in `src/weight.ts` and `quoteShipping(order, zoneCode)` in `src/quote.ts`.

- `zoneCode` must be a known zone. `rateFor` already throws a `RangeError` for an unknown code.
- `order.subtotalCents` and `order.discountCents` are whole numbers of cents, 0 or more. The discount is never more than the subtotal.
- `order.parcelsGrams` has one entry per parcel: its weight in grams. There is at least one parcel. Each weight is a whole number from 1 to 30,000 (`MAX_PARCEL_GRAMS`).
- Any input that breaks these rules throws a `RangeError`.
- Carriers charge by the started kilogram. `billableKg` returns the billable weight in whole kilograms. Weight is always rounded up, never down.
- A paid quote: `baseCents` is the base fee of the zone, `weightCents` is `perKgCents` times the billable weight, and `totalCents` is the sum of both.
- An order ships free when the order value reaches the `freeFromCents` of the zone. A zone with `freeFromCents: null` never ships free. A free quote has `free: true`, and `baseCents`, `weightCents` and `totalCents` are all 0.
- `zone` and `billableKg` are always in the quote, also in a free one.
- Both functions are pure. They do not change their inputs.

The types in `src/` have the details. Gift wrap is priced in another service. Do not handle it here.
