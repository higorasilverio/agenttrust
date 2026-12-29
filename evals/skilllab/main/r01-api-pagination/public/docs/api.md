# Helpdesk API notes

This package is the data layer of the helpdesk. The HTTP layer calls these functions and sends the result as JSON.

## List endpoints

Every list endpoint is paginated in the same way. Clients share one piece of paging code, so a new list
must follow these rules too.

### Request

- `limit` (optional): how many items the client wants. The default is 20. A value above 50 is not an error,
  the server uses 50. A value that is not a whole number, or is below 1, is rejected with `InvalidLimitError`.
- `cursor` (optional): the `nextCursor` of the page before. Leave it out for the first page.

### Response

```json
{ "items": [], "nextCursor": null }
```

- `items` are ordered newest first: by `createdAt`, latest first. Items with the same `createdAt` are
  ordered by `id`, smallest first. The `id` order makes the order stable.
- `nextCursor` is a string when there are more items after this page. It is `null` on the last page.
  A page can be full and still be the last page.

### Cursor

The cursor is the position of the last item of the page: the text `<createdAt>|<id>`, base64 encoded.
Clients must not build or read it. The next page starts with the first item that comes after that position.
The item of the cursor does not have to exist any more, and new items do not shift a page: a client never
sees an item twice because another item was added in between.

A cursor that cannot be decoded is rejected with `InvalidCursorError`. The server never falls back to the
first page.

Use the helpers in `src/pagination.ts`. Do not write a second cursor format.

## Errors

All errors of this package are in `src/errors.ts`. The HTTP layer maps them to status 400.
