# Ticket: cancel order lines and refund them

Today support can only cancel a whole order. Customers often want to cancel one item, or a part of the quantity. Support then cancels the whole order and makes a new one by hand. This ticket adds a partial cancel with a credit note.

Please implement three functions. The stubs and the types are already there.

- `cancelLines(order, items)` in `src/orders.ts`
- `buildCreditNote(order, items, sequence)` in `src/billing.ts`
- `cancelAndRefund(order, items, sequence)` in `src/refunds.ts`

`items` is a list of `{ lineId, quantity }`: how many units of which order line are cancelled now.

## Checks (all three functions)

1. The order status must be `paid` or `packed`. Any other status throws an `OrderStateError`. This check comes first: an order with a wrong status throws `OrderStateError` also when `items` is wrong too.
2. `items` must have at least one entry. Every `lineId` must be a line of the order. No `lineId` may be in `items` twice. Every `quantity` must be a whole number, 1 or more, and not more than the open quantity of the line. The open quantity is `quantity - cancelledQuantity`. Anything else throws a `RangeError`.
3. `sequence` (in the two functions that take it) must be a whole number, 1 or more. Anything else throws a `RangeError`.

## `cancelLines`

4. It returns a new order. For every entry of `items`, the `cancelledQuantity` of that line goes up by the entry `quantity`. All other fields and lines stay as they are, in the same order.
5. When every line of the new order is fully cancelled (`cancelledQuantity` equals `quantity`), the status of the new order is `cancelled`. If not, the status stays as it was.

## `buildCreditNote`

`order` is the order before the cancel.

6. `number` is `documentNumber(CREDIT_NOTE_PREFIX, order.id, sequence)`. `orderId` is the id of the order.
7. `lines` has one entry for each entry of `items`, in the order of `items`. `netCents` of a line is `unitPriceCents` times the cancelled `quantity`.
8. `taxCents` of a line is `netCents` times `taxRatePercent` / 100, rounded half up to whole cents. Each line is rounded on its own.
9. `netCents` and `taxCents` of the credit note are the sums of the line values. They are not rounded again.
10. `restockFeeCents`: when the order status is `packed`, the warehouse must unpack the goods, and we keep a fee. The fee is `RESTOCK_FEE_PERCENT` percent of the `netCents` of the credit note. Tax is not part of the fee base. The fee is rounded down to whole cents. When the order status is `paid`, the fee is 0.
11. `refundCents` is `netCents + taxCents - restockFeeCents`.

## `cancelAndRefund`

12. It returns `{ order, creditNote }`: `order` is the result of `cancelLines`, and `creditNote` is the result of `buildCreditNote` for the order before the cancel.

## For all three

13. The inputs are not changed.

The text of the error messages is up to you. You may add helper functions and split the code as you like. Only the three signatures must stay.
