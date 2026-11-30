# Money allocation

We split an amount of money between several parties by weight. Today we sometimes lose or create one cent. We need one function that splits exactly.

Implement `allocate(totalCents, shares)` in `src/index.ts`.

## Rules

1. `totalCents` is a whole number of cents, 0 or more. The result has one entry per share, in the same order, with the same `id`. Every `cents` value is an integer, 0 or more.
2. The `cents` values add up to exactly `totalCents`. No cent is lost or created.
3. The exact share of a party is `totalCents × weight / (sum of all weights)`. Each party first gets its exact share rounded down.
4. The cents that are left after rule 3 are given out one by one: one extra cent to the party with the largest fractional part of its exact share, then the next largest, and so on. On a tie, the party that comes first in the list gets the cent.
5. A party with weight 0 always gets 0.
6. When `totalCents` is 0, every party gets 0. An empty list with `totalCents` 0 gives an empty list.
7. Throw a `RangeError` when:
   - `totalCents` is negative or not an integer;
   - a weight is negative or not finite;
   - `totalCents` is more than 0 and there is nobody to give it to (the list is empty, or every weight is 0).
8. Do not change the input.

Example: 100 cents between three equal parties gives 34, 33, 33.
