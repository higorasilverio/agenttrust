# Ticket: consumer for the orders event stream

The broker delivers every event at least once. When our handler fails, the broker delivers the same event again later. Today we run the handler for every delivery. Customers get the same email twice, and one broken event can go round for days.

Please implement `createConsumer(handler, config)` in `src/consumer.ts`. It returns a consumer with `receive`, `parked` and `stats`. See `docs/events.md` for the background.

- `config` is checked with `checkConfig` (it throws a `RangeError`).
- `receive(event, nowMs)` takes one delivery and returns an `Outcome`. `nowMs` is the time of this delivery. The consumer never reads a clock. Deliveries come in time order.
- `event.id` must be a non-empty string. `event.occurredAtMs` and `nowMs` must be whole numbers, 0 or more. If not, `receive` throws a `RangeError` and nothing else happens.
- To handle an event, the consumer calls `handler(event, attempt)`. `attempt` is 1 for the first run of this event, 2 for the second, and so on.
- When the handler returns, the status is `done`. The id of a done event is remembered for `dedupTtlMs`. A delivery of a remembered id gets the status `duplicate` and the handler is not called. When an id is not remembered any more, a delivery of it is handled like a new event.
- When the handler throws, the error does not leave `receive`. The status is `retry`, and the broker will deliver the event again.
- When attempt number `maxAttempts` fails, the event is parked: the status is `parked`, and `parked()` lists the event with its number of attempts and the time. The broker stops its own retries for a parked event.
- Events can reach us long after they happened. An event that is older than `maxAgeMs` is late. A late event is not handled: the status is `late` and the handler is not called. A late event is not parked and its id is not remembered.
- A remembered id is always a `duplicate`, also when the event is old.
- `outcome.attempt` is the attempt number that ran (`done`, `retry`, `parked`). It is 0 for `duplicate` and `late`.
- `stats()` counts the outcomes by status.
- Events with different ids do not affect each other.

Waiting between attempts is the job of the broker (`src/backoff.ts`). Do not wait in the consumer.
