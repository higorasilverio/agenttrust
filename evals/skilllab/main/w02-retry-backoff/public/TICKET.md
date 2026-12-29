# Ticket: retry helper with exponential backoff

Our sync jobs call a partner API that fails for a short time now and then. Each job has its own copy of a retry loop, and the copies do not agree. We want one shared helper.

Please implement `retry(operation, options)` in `src/retry.ts`. The types there have the option names.

- `operation` is an async function with no arguments. `retry` resolves with the value of the first call that succeeds and makes no more calls after it.
- `maxAttempts` is the total number of calls of `operation`, the first call included. With `maxAttempts: 3` there are at most 3 calls.
- After failed attempt `n` (the first attempt is `n = 1`), wait `min(baseDelayMs * factor ** (n - 1), maxDelayMs)` milliseconds, then call again. Example: base 50, factor 3, cap 1000 gives the waits 50, 150, 450, 1000, 1000.
- Do not round the delay and do not add jitter. `maxDelayMs` may be smaller than `baseDelayMs`; the formula still holds.
- Wait only by calling `await options.sleep(ms)`, exactly once per wait, also when the delay is 0. Do not use `setTimeout` or any other timer.
- There is no wait before the first attempt and no wait after the last failed attempt.
- When every attempt fails, `retry` rejects with the error of the last attempt: the same value, not wrapped.
- `shouldRetry(error, attempt)` is optional. It is called after every failed attempt except the last one, with the error and the attempt number `n`. If it returns `false`, `retry` rejects with that error at once: no wait, no more calls. Without it, every error is retried.
- Options are checked before the first call. `maxAttempts` must be a whole number, 1 or more. `baseDelayMs` and `maxDelayMs` must be finite numbers, 0 or more. `factor` must be a finite number, 1 or more. If a check fails, `retry` rejects with a `RangeError` and `operation` is never called.
- `maxAttempts`, `baseDelayMs`, `factor`, `maxDelayMs` and `sleep` are required. There are no default values.
- `sleep` and `shouldRetry` need no runtime check. The types cover them.
