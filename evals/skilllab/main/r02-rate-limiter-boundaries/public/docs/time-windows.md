# Time windows

Several features count events in a time window: failed logins, password reset mails.
All of them follow the same rules, so support can explain every limit in the same way.

## Rules

1. Windows slide. We look back `windowMs` from the current time. There are no fixed buckets, and nothing resets on the minute or on the hour.
2. Both ends count. An event that is exactly `windowMs` old is still inside the window. It drops out 1 ms later.
3. Time comes from a `Clock` (see `src/clock.ts`). No module calls `Date.now()` directly. The clock is the last constructor argument and defaults to `systemClock`.
4. Timestamps are epoch milliseconds.

## Example

With `windowMs = 60000`, an event at 12:00:00.000 still counts at 12:01:00.000. It does not count at 12:01:00.001.

## Why both ends count

We tell users "try again after 15 minutes". "After" means later than 15 minutes, so at exactly 15 minutes the old event must still count.
