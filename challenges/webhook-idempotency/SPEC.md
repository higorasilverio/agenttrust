# Idempotent webhook processor

Our payment provider sends webhook events. It can send the same event more than once, sometimes at the same time. We must run our handler once per event.

Implement `createProcessor(handler)` in `src/index.ts`. It returns a `process(event)` function.

## Rules

1. The first time an event id is seen, run the handler with the event. Resolve with `'processed'`.
2. If the event id was already processed with success, do not run the handler. Resolve with `'duplicate'`.
3. If a call arrives while the same event id is still being processed, do not run the handler again. The call waits for the attempt that is in progress:
   - if that attempt succeeds, resolve with `'duplicate'`;
   - if that attempt fails, reject with the same error.
4. If the handler fails, reject with the handler's error. The event is not marked as processed, so a later call runs the handler again.
5. The handler can fail by returning a rejected promise or by throwing synchronously. Both are failures. `process(event)` never throws synchronously; it returns a promise that rejects.
6. Events with different ids are independent. A slow event must not block another event.
7. Each processor returned by `createProcessor` has its own state.
