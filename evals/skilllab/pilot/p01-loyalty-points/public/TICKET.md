# Ticket: loyalty points for an order

Marketing is starting a loyalty program. A customer earns 1 point for every full 10 dollars spent.

Please implement `pointsForOrder(lines)` in `src/index.ts`.

- Each line has `priceCents` (price of one unit, in cents) and `quantity`.
- `priceCents` must be a whole number, 0 or more. `quantity` must be a whole number, 1 or more. Anything else throws a `RangeError`.
- An order with no lines earns 0 points.
- The result is a whole number of points.

The types in `src/index.ts` have the details.
