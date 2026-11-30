# Ticket: rate limit per API key

One client is flooding our public API. We need a limit per API key: at most `limit` requests in any `windowMs` period.

Please implement `createRateLimiter(options)` in `src/index.ts`. It must be a true sliding window; our old fixed window let clients send a double burst at the window edge. A request stops counting exactly `windowMs` after it was made. Rejected requests do not count against the limit.

`tryAcquire(key)` tells the caller if the request is allowed, how many requests are left, and how long to wait before trying again. Invalid options should throw a `RangeError`.

The types in `src/index.ts` have the details.
