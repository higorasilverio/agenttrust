# Caching

The catalog is read very often and changes rarely. So read endpoints may keep their result in the cache.
The cache is `ctx.cache` (see `src/cache.ts`). Time is always passed in as `nowMs`. No code reads the clock.

## Keys

A cache key is made with `cacheKey(resource, ...parts)`.

- `resource` is the name of the data: `parts` or `suppliers`.
- The other parts are everything that changes the result. Two requests that can give different results must never share a key.

## How long

| Kind of endpoint | Time to live | Constant |
| --- | --- | --- |
| Detail (one item) | 5 minutes | `DETAIL_TTL_MS` |
| List (one page) | 30 seconds | `LIST_TTL_MS` |

Lists change more often than single items, because every new item changes a list. So a list page lives for a shorter time.
`cache.set` with no time to live keeps the entry for 5 minutes. That is right for a detail endpoint only.

## Writes

Code that changes data drops the cached entries of that data. It calls `cache.dropPrefix` with the resource name and a colon.
So after a write, the next read is fresh. Entries of other resources stay.

## What is not cached

Stock levels on the "order now" screen come from the warehouse service, not from this cache.
