# Sliding window rate limiter

Our public API needs a limit per API key. A fixed window lets clients send a double burst at the window edge, so we want a true sliding window.

Implement `createRateLimiter(options)` in `src/index.ts`. It returns an object with `tryAcquire(key)`.

## Rules

1. A request at time `t` is allowed when fewer than `limit` allowed requests of the same key have a timestamp inside the window `(t - windowMs, t]`.
2. The window start is exclusive. A request made at time `t0` no longer counts at time `t0 + windowMs`.
3. Only allowed requests count. A rejected request does not use a slot and does not extend the wait.
4. `tryAcquire` returns `{ allowed, remaining, retryAfterMs }`:
   - `remaining`: free slots for that key after this call. It is 0 when the request is rejected.
   - `retryAfterMs`: 0 when allowed. When rejected, the milliseconds until the oldest counted request leaves the window.
5. Keys are independent.
6. Read the time from `options.now()` when it is given. Otherwise use `Date.now()`. Time never goes backwards.
7. `createRateLimiter` throws a `RangeError` when `limit` is not an integer or is less than 1, or when `windowMs` is not finite or is not greater than 0.
