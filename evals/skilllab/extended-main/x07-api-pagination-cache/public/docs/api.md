# API rules

These rules are for every endpoint of the catalog service.

## List endpoints

A list endpoint returns one page: `{ items, nextToken }`.

- The caller may send `limit`: how many items the page should have.
- With no `limit`, the page has `DEFAULT_PAGE_SIZE` items.
- `limit` must be a whole number, 1 or more. Any other value is an invalid query.
- A `limit` above `MAX_PAGE_SIZE` is not an error. The service uses `MAX_PAGE_SIZE` and returns that many items.
- `nextToken` is the page token of the next page. The caller sends it back as `token` to get that page.
- `nextToken` is `null` on the last page, also when the last page is full.
- A `token` that the service cannot read is an invalid query.

Page tokens are made and read by `src/paging.ts`. The numbers are in `src/config.ts`.

## Detail endpoints

A detail endpoint returns one item, or `null` when the item does not exist. A missing item is not an error.

## Errors

See `src/errors.ts`. Callers look at the `code` of the error, not at the message text.

## Versions

The mobile app sends its version in every request. The gateway checks it. Nothing in this service reads it.
