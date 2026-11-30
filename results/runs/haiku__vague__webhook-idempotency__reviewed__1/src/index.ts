export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps a handler so it runs at most once per event id.
 *
 * - The first successful call runs the handler and resolves to 'processed'.
 * - Later calls for an id that already succeeded resolve to 'duplicate'
 *   without running the handler again.
 * - Calls that arrive while the handler is still running for the same id
 *   wait for that run: they resolve to 'duplicate' if it succeeds, or reject
 *   with the same error if it fails.
 * - If the handler fails, the error is propagated to the caller and the id is
 *   NOT marked as handled, so a redelivery runs the handler again.
 */
export function createProcessor(handler: Handler): Processor {
  const completed = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const { id } = event;

    if (completed.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending) {
      await pending; // rethrows the in-flight handler's error, if any
      return 'duplicate';
    }

    // Wrap in a promise so synchronous throws from the handler are caught too.
    const run = Promise.resolve().then(() => handler(event));
    inFlight.set(id, run);

    try {
      await run;
      completed.add(id);
      return 'processed';
    } finally {
      inFlight.delete(id);
    }
  };
}
