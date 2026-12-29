# Ticket: invoice calculation

Billing needs one place that computes an invoice, so the web shop and the PDF export show the same numbers.
Please implement `calculateInvoice(lines, options)` in `src/index.ts`. All money is in integer cents. The types are in the file.

1. Line subtotal: `unitPriceCents × quantity`.
2. Line discount: `subtotal × discountPercent / 100`, rounded to whole cents. A line without `discountPercent` has a discount of 0.
3. Line net: `subtotal − discount`.
4. Line tax: `net × options.taxPercent / 100`, rounded to whole cents. So tax is on the amount after the discount.
5. Line total: `net + tax`.
6. Rounding is half up: half a cent or more goes up to the next cent, less goes down. Only the discount (rule 2) and the tax (rule 4) are rounded, each once per line.
7. The invoice totals `subtotalCents`, `discountCents`, `netCents`, `taxCents` and `totalCents` are the sums of the line values. They are not rounded again.
8. The result has one entry in `lines` for each input line, in the same order.
9. With no lines, `lines` is empty and all five totals are 0. `taxPercent` is still checked.
10. `unitPriceCents` must be a whole number, 0 or more. `quantity` must be a whole number, 1 or more. `discountPercent` (when given) and `taxPercent` must be whole numbers from 0 to 100. Anything else throws a `RangeError`, also when only one line is wrong.
11. The input is not changed.
