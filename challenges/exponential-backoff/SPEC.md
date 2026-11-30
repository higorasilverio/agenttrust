# Retry with exponential backoff

We call unstable external APIs. We need one helper that retries a failing operation and waits longer after each failure.

Implement `retry(fn, options)` in `src/index.ts`.

## Rules

1. Call `fn(attempt)`. The attempt number starts at 1. Resolve with the value of the first attempt that succeeds.
2. An attempt fails when `fn` returns a rejected promise or throws synchronously.
3. After a failed attempt, retry only if both are true:
   - fewer than `maxAttempts` attempts were made (`maxAttempts` counts the first attempt too);
   - `shouldRetry(error, attempt)` returns `true`. Default: always `true`.
4. Before the next attempt, wait. The delay after failed attempt number `n` is `min(maxDelayMs, baseDelayMs * factor^(n - 1))`. Default `factor` is 2. Example with base 100: 100, 200, 400, ...
5. Wait by calling `options.sleep(delayMs)` when it is given. Otherwise use `setTimeout`.
6. When no retry happens, reject with the error of the last attempt. Do not wait after the last attempt.
7. Validate the options before the first attempt. The returned promise rejects with a `RangeError`, and `fn` is never called, when:
   - `maxAttempts` is not an integer or is less than 1;
   - `baseDelayMs` or `maxDelayMs` is negative or not finite;
   - `factor` is less than 1 or not finite.
