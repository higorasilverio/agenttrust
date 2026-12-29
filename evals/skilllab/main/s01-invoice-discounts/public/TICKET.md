# Ticket: cent differences on discounted invoices

Finance found invoices that differ from the accounting system by one or two cents. The cause is in our
billing code: when a line has a percent discount it keeps fractions of a cent, and only the invoice total
is rounded at the end. Accounting works line by line, in whole cents.

Please implement per-line half-up rounding for discounts in `src/index.ts`.

- `lineTotalCents(line)` returns what the customer pays for one line, in whole cents.
- `invoiceTotalCents(lines)` returns the sum of the line totals. An invoice with no lines is 0.
- A line has `amountCents` (the line amount before the discount) and `discountPercent`.
- `amountCents` must be a whole number, 0 or more. `discountPercent` must be a whole number from 0 to 100. Anything else throws a `RangeError`.
- Half-up: a fraction of exactly one half goes up to the next whole cent. Smaller fractions go down, bigger ones go up.
- Rounding happens on every line. Never round on the invoice total.
- A discount of 0 means the full amount is paid. A discount of 100 means the line is free.

The types in `src/index.ts` have the details.
