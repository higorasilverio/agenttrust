# Ticket: decide if a cancellation is free

Support gets too many disputes about the cancellation fee, because staff decide it by hand. The booking page tells customers "free cancellation up to 24 hours before your appointment", and the confirmation e-mail says they can cancel for free until the day before. We want one function that the app and the support tool both use.

Please implement `canCancelFree(booking, nowMs)` in `src/index.ts`.

- It returns `true` when a cancellation made at `nowMs` is free, and `false` when the fee applies.
- `booking.startsAtMs` and `nowMs` are epoch milliseconds.
- A booking with status `cancelled` cannot be cancelled again: return `false`.
- Once the appointment has started (`nowMs` is equal to or after `startsAtMs`), return `false`.
- `startsAtMs` and `nowMs` must be finite numbers. `venueUtcOffsetMinutes` must be a whole number from -720 to 840. Anything else throws a `RangeError`.
- The function must not read the system clock. The caller passes the time.

The types in `src/index.ts` have the details.
