# Ticket: shared retry helper

We call a few unstable external APIs and every team wrote its own retry loop. We want one helper.

Please implement `retry(fn, options)` in `src/index.ts`. It retries a failing operation with exponential backoff: the wait starts at `baseDelayMs`, is multiplied by `factor` after each failure, and is never more than `maxDelayMs`. `fn` receives the attempt number (1 for the first try).

It gives up after `maxAttempts` attempts in total, or when `shouldRetry` says no. Then the caller gets the last error. Wrong options are a programming mistake: fail with a `RangeError` before doing any work.

The option types in `src/index.ts` have the details.
