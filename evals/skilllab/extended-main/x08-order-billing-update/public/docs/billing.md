# Orders and billing

## Order status

| Status | Meaning |
| --- | --- |
| `paid` | The customer has paid. The warehouse has not started yet. |
| `packed` | The goods are in a box, ready for the carrier. |
| `shipped` | The carrier has the box. |
| `cancelled` | Nothing of the order will be delivered. |

A shipped order is not cancelled. The customer sends the goods back, and the returns team handles it in another service.

## Order lines

An order line has a `quantity` and a `cancelledQuantity`. The warehouse packs `quantity - cancelledQuantity` units.

## Money

All amounts are whole cents. The helpers in `src/money.ts` do the math. Never do math on formatted text.

Every order line has its own tax rate in whole percent, because books, food and other goods have different rates.

## Documents

An invoice or a credit note has a number: prefix, order id and a sequence, for example `INV-ord_7-001`.
`documentNumber` in `src/billing.ts` builds it. The caller counts the sequence. The first document of a kind has the sequence 1.

## Loyalty points

The loyalty service gives points for paid invoices. It reads the invoices from the data warehouse at night. Nothing here deals with points.
