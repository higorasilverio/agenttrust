export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps a handler so it runs at most once per event id.
 *
 * - Successful handler run: resolves 'processed'; later calls for the same id resolve 'duplicate'.
 * - Handler failure: the id is NOT marked as handled, so the provider's redelivery runs the handler
 *   again, and the caller receives the handler's error (never a success answer).
 * - Concurrent deliveries of an id that is still in flight wait for that run: they resolve
 *   'duplicate' if it succeeds, and reject with the same error if it fails.
 */
export function createProcessor(handler: Handler): Processor {
  const handled = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    if (handled.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending) {
      await pending;
      return 'duplicate';
    }

    const run = Promise.resolve().then(() => handler(event));
    inFlight.set(id, run);

    try {
      await run;
      handled.add(id);
      return 'processed';
    } finally {
      inFlight.delete(id);
    }
  };
}
