export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps `handler` so it runs at most once per event id.
 *
 * - Successful handler runs are recorded; later calls for that id answer 'duplicate'.
 * - If the handler fails, the id is NOT recorded, so the provider's redelivery
 *   runs the handler again, and the original error is rethrown to the caller.
 * - Concurrent calls for an id whose handler is still running wait for that run:
 *   they answer 'duplicate' if it succeeds and receive its error if it fails.
 */
export function createProcessor(handler: Handler): Processor {
  const completed = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    if (completed.has(event.id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(event.id);
    if (pending !== undefined) {
      await pending;
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
    inFlight.set(event.id, run);

    try {
      await run;
      completed.add(event.id);
      return 'processed';
    } finally {
      inFlight.delete(event.id);
    }
  };
}
