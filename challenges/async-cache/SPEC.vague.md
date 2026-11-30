# Ticket: cache for the pricing service

The pricing service is slow and we ask it for the same key again and again. Please put a cache in front of it.

Implement `createCache(loader, options)` in `src/index.ts`. `get(key)` gives the loaded value and keeps it for `ttlMs`. After that the value is too old and must be loaded again. When many requests ask for the same key at the same time, the loader must be called only once.

If the loader fails, the callers get the error. Do not keep the failure: the next `get` tries again.

We call `invalidate(key)` right after we change a price. After that, `get` must never give a value that was read before the change. Invalid options should throw a `RangeError`.

The types in `src/index.ts` have the details.
