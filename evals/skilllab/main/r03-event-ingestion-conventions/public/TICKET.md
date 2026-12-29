# Ticket: ingest `stock.received` events

The warehouse system now sends a `stock.received` event when a delivery is put on the shelves.
Today somebody types these numbers in by hand. They are often late, so we turn down orders for stock we really have.

Please implement `handleStockReceived(event, deps)` in `src/handlers/stockReceived.ts`. The file already has the signature.

- A valid event has `eventId` (a non-empty string), `sku` (a non-empty string) and `quantity` (a whole number, 1 or more).
- A valid event adds `quantity` to the available stock of `sku`. A sku we have never seen starts at 0.
- On success the result is `{ ok: true, sku, available }`. `available` is the stock of the sku right after this delivery.
- An event that is not valid must not change any stock.
- Follow the conventions of our event ingestion. `handleOrderPlaced` is the handler we have today.

Keep the existing tests green.
