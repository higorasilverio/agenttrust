# Ticket: match bank lines to invoices

Today finance matches the bank export to the open invoices by hand, in a spreadsheet. We want to do it in code. `parseRefs` in `src/refs.ts` already reads the invoice numbers from the reference text of a bank line. See `docs/reconciliation.md` for the background.

Please implement `classify` in `src/status.ts`, `allocate` in `src/allocate.ts` and `reconcile` in `src/reconcile.ts`.

**Inputs**

- An invoice `amountCents` and a line `amountCents` are whole numbers, 1 or more. Invoice ids are unique.
- `paidCents` in `classify` is a whole number, 0 or more.
- `allocate` needs one invoice amount or more.
- Any input that breaks these rules throws a `RangeError`.

**`classify(amountCents, paidCents)`** gives the status of one invoice.

- `open`: nothing was paid.
- `settled`: the invoice amount was paid. Banks take charges on the way, so the money that arrives is often a little off. A small mismatch (up to `TOLERANCE_CENTS`) must not keep an invoice open.
- `partial`: something was paid, but too little to be settled.
- `overpaid`: too much was paid to be settled.

**`allocate(lineAmountCents, invoiceAmountsCents)`** One bank transfer can pay several invoices. The function says how much of the line goes to each invoice. The result has the same order as `invoiceAmountsCents`. Every entry is a whole number, 0 or more, and the entries always add up to `lineAmountCents`.

- The line has exactly the money the invoices need: every invoice gets its amount.
- The line has more money: every invoice gets its amount, and the extra goes on top of the first invoice.
- The line has less money: the money is split over the invoices. No invoice gets more than its amount.

**`reconcile(invoices, lines)`** builds the report.

- Lines are handled in the given order.
- A line goes to `unmatched`, and none of its money is used, in these cases. Check them in this order:
  1. its reference has no invoice number: reason `no-reference`;
  2. it names an invoice that is not in `invoices`: reason `unknown-invoice`;
  3. it names an invoice that an earlier matched line has named: reason `already-matched`.
- Every other line is matched. Its amount goes through `allocate`, over the invoices it names, in the order `parseRefs` returns them.
- `report.invoices` has one entry per invoice, in the order of `invoices`. `paidCents` is the money the invoice got, `differenceCents` is `paidCents` minus `amountCents`, and `status` comes from `classify`.
- `report.unmatched` is in line order.
- All three functions are pure. They do not change their inputs.

All amounts are in euro cents. Posting the result to the ledger is another ticket.
