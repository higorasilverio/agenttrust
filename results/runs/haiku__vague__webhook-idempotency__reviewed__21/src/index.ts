export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps a handler so it runs at most once per event id.
 *
 * - An event whose handler succeeded is answered with 'duplicate' on later calls.
 * - A failed handler does not mark the event as handled, so a redelivery runs it again,
 *   and the caller receives the handler's error (never a success answer).
 * - A redelivery that arrives while the handler is still running waits for that run:
 *   it answers 'duplicate' if the run succeeded, and receives the same error if it failed.
 */
export function createProcessor(handler: Handler): Processor {
  const completed = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    const id = event.id;

    if (completed.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending) {
      await pending;
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
      completed.add(id);
    })();

    inFlight.set(id, run);
    try {
      await run;
    } finally {
      inFlight.delete(id);
    }
    return 'processed';
  };
}
