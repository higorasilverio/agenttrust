# Ticket: invoices are wrong by one cent

Finance found invoices that do not match the accounting system by a cent or two. We need one function that everyone uses.

Please implement `calculateInvoice(items, options)` in `src/index.ts`. Prices come in dollars; the result must be exact, in whole cents.

The invoice discount is applied to each line before tax. Each line has its own tax rate. The accounting system rounds half up to the cent on each line and then adds the lines, so we must do the same. Invalid input should throw a `RangeError`.

The types in `src/index.ts` have the details.
