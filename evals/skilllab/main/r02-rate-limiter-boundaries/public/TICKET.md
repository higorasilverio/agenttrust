# Ticket: rate limit for API keys

Partners call our public API with an API key. Last week one partner script got stuck in a loop and sent
thousands of requests in a few seconds. We need a limit per key.

Please implement the `RateLimiter` class in `src/rateLimiter.ts`. The file already has the signatures.

- `new RateLimiter({ limit, windowMs }, clock)`: a key may make `limit` requests per `windowMs`.
- `limit` and `windowMs` must be whole numbers, 1 or more. Anything else throws a `RangeError` from the constructor.
- `tryAcquire(apiKey)` returns `true` and counts the request when the key is under its limit.
  It returns `false` when the key is at its limit. A rejected request is not counted.
- `remaining(apiKey)` returns how many more requests the key can make right now. It does not count as a request.
- Each key has its own count. Any string is a valid key.
- Be consistent with how we treat time windows elsewhere in this service.

Keep the existing tests green.
