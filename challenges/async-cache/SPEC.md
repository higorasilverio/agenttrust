# Async cache with invalidation

The pricing service is slow, and we call it many times with the same key. We need a cache in front of it.

Implement `createCache(loader, options)` in `src/index.ts`.

## Rules

1. The first `get(key)` calls `loader(key)` and resolves with the loaded value.
2. A loaded value is fresh for `ttlMs` milliseconds after its load finished. While it is fresh, `get(key)` resolves with it and does not call the loader.
3. When the value is not fresh any more, `get(key)` calls the loader again and resolves with the new value. An old value is never returned after it expired, also not when the new load fails.
4. Calls to `get(key)` that arrive while a load for that key is in progress share that load. The loader is called once and every caller gets the same result.
5. When a load fails, every caller that waits for it rejects with the same error. The failure is not cached: the next `get(key)` calls the loader again.
6. `invalidate(key)` removes the value of that key. The next `get(key)` calls the loader. Invalidating a key that is not in the cache does nothing.
7. `invalidate(key)` can be called while a load for that key is in progress. That load started before the invalidation, so its result is too old:
   - a `get(key)` that comes after the invalidation starts a new load and resolves with the result of the new load;
   - the result of the old load is never stored in the cache, also not when it finishes after the new load.
8. Keys are independent. A slow load for one key does not block another key. Invalidating one key does not touch another key.
9. Time comes from `options.now()`. Default: `Date.now`.
10. `ttlMs` must be a finite number greater than 0. If not, `createCache` throws a `RangeError`.
11. Each cache returned by `createCache` has its own state.
