export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Runs `handler` at most once per event id.
 *
 * - First successful run of an id resolves `'processed'`.
 * - Any later call for an id whose handler already succeeded resolves `'duplicate'`
 *   without running the handler again.
 * - Calls that arrive while the handler is still running wait for that run:
 *   they resolve `'duplicate'` if it succeeds, or reject with its error if it fails.
 * - If the handler fails (or throws synchronously), the error is rethrown to the
 *   caller and the id is NOT marked as handled, so a provider retry runs it again.
 */
export function createProcessor(handler: Handler): Processor {
  const completed = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    if (completed.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending !== undefined) {
      await pending; // rejects with the handler's error if that run failed
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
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
