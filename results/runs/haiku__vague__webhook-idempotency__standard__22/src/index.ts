export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps `handler` so that it runs at most once per event id.
 *
 * - An id whose handler succeeded is answered with 'duplicate' from then on.
 * - If the handler fails, the error is rethrown to the caller and the id is
 *   NOT marked as done, so a redelivered event is processed again.
 * - Concurrent deliveries of an id that is still in flight wait for the
 *   first attempt: they answer 'duplicate' if it succeeds, and receive the
 *   same error if it fails (so the provider redelivers them too).
 */
export function createProcessor(handler: Handler): Processor {
  const done = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    const id = event.id;

    if (done.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending) {
      await pending;
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
    inFlight.set(id, run);

    try {
      await run;
      done.add(id);
      return 'processed';
    } finally {
      inFlight.delete(id);
    }
  };
}
