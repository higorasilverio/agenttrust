# Ticket: split payments lose a cent

When a payment is split between several sellers, the parts sometimes do not add up to the payment: one cent is lost or created. Finance needs this to stop.

Please implement `allocate(totalCents, shares)` in `src/index.ts`. It splits an amount between parties by weight and returns the parts in the same order.

Everybody gets their share rounded down. The cents that are left go, one each, to the parties that lost the most in the rounding; on a tie, the party that is earlier in the list gets it. No cent may be lost or created. Invalid input should throw a `RangeError`.

The types in `src/index.ts` have the details.
