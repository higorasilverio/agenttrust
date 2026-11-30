# Invoice calculator

Finance found invoices that are wrong by one cent. We need one function that calculates invoice amounts exactly.

Implement `calculateInvoice(items, options)` in `src/index.ts`.

## Rules

1. `unitPrice` is in dollars and has at most 2 decimal places (example: `19.99`). Every output field is an integer number of cents. Results must be exact: floating point errors are not acceptable.
2. Line subtotal = unit price in cents × `quantity`.
3. Line discount = line subtotal × `discountPercent` / 100, rounded half up to a whole cent. Default `discountPercent` is 0.
4. Line tax = (line subtotal − line discount) × `taxRatePercent` / 100, rounded half up to a whole cent. Default `taxRatePercent` is 0.
5. Rounding happens per line. `subtotalCents`, `discountCents` and `taxCents` are the sums of the line values. Never round the sums again.
6. `totalCents` = `subtotalCents` − `discountCents` + `taxCents`.
7. Percent values have at most 2 decimal places (example: `8.25`).
8. No items means every field is 0.
9. Throw a `RangeError` when:
   - `unitPrice` is negative or not finite;
   - `quantity` is not a positive integer;
   - `taxRatePercent` is negative or not finite;
   - `discountPercent` is less than 0, more than 100, or not finite.
10. Do not change the input.

"Rounded half up" means 0.5 cent goes up: 22.5 → 23, 22.4 → 22.
