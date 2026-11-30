# Ticket: stop double-processing webhooks

Our payment provider sometimes sends the same webhook event more than once, and last week a customer was charged twice.

Please implement `createProcessor(handler)` in `src/index.ts` so the handler runs once per event id. `process(event)` should answer `'processed'` when it ran the handler and `'duplicate'` when the event was already handled.

If the handler fails, the caller must get the handler's error, because the provider then sends the event again and we must be able to process it. A caller must never get a success answer for an event whose handler did not succeed.
