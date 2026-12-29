# Ticket: small in-memory cache with expiry

The pricing page loads the same catalog records again and again, and the catalog service is slow. We want a small in-memory cache in front of it. Two bugs of the old ad-hoc cache must not come back: several page requests loaded the same record at the same time, and a failed load was kept as if it was a value.

Please implement the class `TtlCache<V>` in `src/ttl-cache.ts`. The types there have the names.

- `new TtlCache({ ttlMs, now })`. `ttlMs` must be a finite number greater than 0, otherwise the constructor throws a `RangeError`. `now()` returns the current time in milliseconds. Read the time only through `now()`, never through `Date.now()` or timers.
- `get(key, loader)` returns a promise. `key` must be a non-empty string, otherwise the promise rejects with a `TypeError` and `loader` is not called. `loader` is an async function with no arguments.
- If the cache holds a fresh value for `key`, `get` resolves with it and does not call `loader`.
- Otherwise `get` calls `loader()` once, resolves with its value and stores the value. Every resolved value is stored, `undefined` and `null` included.
- The age of a value counts from the moment its load finished: read `now()` when `loader` resolves. Reading a value does not change its age.
- A value is fresh while its age is less than `ttlMs`. A value that is exactly `ttlMs` old is expired.
- While a load for a key is in progress, other `get` calls for the same key do not call their own `loader`. They wait for that load and get the same value or the same error. Different keys load independently.
- A failed load is not stored. Every waiting caller gets a rejection with the loader's error (the same value, not wrapped), and the next `get` calls its `loader` again.
- An expired value is never returned, also when the new load fails.
- `invalidate(key)` removes the stored value of `key`. If a load for `key` is in progress, callers that already wait still get its result, but that result is not stored, and later `get` calls start a new load and never join the old one.
- `invalidate` for a key that is not in the cache does nothing. It returns nothing and never throws.
- There is no size limit, no background cleanup and no other public method.
- `now` and `loader` need no runtime check. The types cover them.
