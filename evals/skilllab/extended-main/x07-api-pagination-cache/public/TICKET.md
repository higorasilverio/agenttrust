# Ticket: list the parts of a category

The workshop app has a "parts" screen. It shows the spare parts of one category (brakes, chains, tires ...).
Today the app loads the whole catalog and filters it on the phone. The catalog now has many thousand parts, and the screen is slow.

Please implement `listParts(ctx, category, query, nowMs)` in `src/parts.ts`: a paginated list endpoint with a cache.

- It returns only the parts whose `category` is the same as `category`.
- The parts are sorted by `sku`, A to Z.
- A category with no parts gives an empty page. This is not an error.
- The result is cached, like the other cached endpoints of this service. The catalog is read very often and changes rarely.
- The function does not change the store.

This service already has list endpoints and cached endpoints. The new endpoint must behave like them: same paging rules, same cache rules, same errors. See `docs/` and the code in `src/`.

The stub and the types are already there. `listParts` is already exported from `src/index.ts`.
