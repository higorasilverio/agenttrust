# Reconciliation

## The bank export

The bank gives us one file per day. One line is one transfer that arrived on our account.
A line has an id, a free reference text, an amount in cents and a value date.

Customers type the reference by hand. It can hold one invoice number, several invoice numbers, or none.
Invoice numbers look like `INV-1042`. `parseRefs` finds them. It does not care about upper or lower case.

## Invoices

An invoice has one amount and one customer. We only load invoices that are not closed yet.

## Statuses

| Status | Meaning |
| --- | --- |
| `open` | No money came in for this invoice. |
| `partial` | Some money came in. Collections follows up. |
| `settled` | The invoice is closed. |
| `overpaid` | More money came in than we asked for. Finance contacts the customer. |

## Small mismatches

Banks take charges on the way, and customers make typing mistakes. Finance does not want to chase cents.
The limit for a small mismatch is `TOLERANCE_CENTS` in `src/policy.ts`. Finance owns this number.

## Unmatched lines

A line we cannot match goes to a list for the finance team. They fix it by hand the next morning.

## Month close

At month close a job flags bank lines that are older than `STALE_AFTER_DAYS`. That job is not part of matching.

## Currency

All accounts are in euro. Amounts are whole cents. `formatCents` is only for the report page.
