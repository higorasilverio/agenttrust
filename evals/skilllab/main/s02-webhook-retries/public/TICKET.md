# Ticket: stop double handling of webhook deliveries

Our payment provider sometimes sends the same event twice, a few milliseconds apart. Both deliveries reach our handler at the same time and the customer gets two receipts. Every event has a unique `id`, so we can see that two deliveries are the same event.

Please implement `WebhookProcessor` in `src/index.ts`.

- `new WebhookProcessor(handler)`: `handler(event)` does the real work and returns a promise with its result.
- `process(event)` returns a promise with the result for that event.
- `event.id` must be a non-empty string. If it is not, `process` rejects with a `TypeError` and the handler is not called.
- For one event id, never more than one handler call runs at a time. A delivery that arrives while a call for the same id is in progress waits for that call. It does not start a second call next to it.
- When the handler succeeds for an id, the result is kept. Every delivery with that id gets this same result, also the ones that were waiting, and the handler is not called again for that id.
- A failure is not kept. When the handler rejects, the delivery that started that call rejects with the same error. A delivery that arrives after that failure starts a fresh handler call.
- Different event ids do not block each other.

The types in `src/index.ts` have the details.
