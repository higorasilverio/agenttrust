export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps `handler` so that it runs at most once per event id.
 *
 * - First successful run of an id resolves `'processed'`.
 * - Any later call for an id whose handler already succeeded resolves `'duplicate'`.
 * - A call that arrives while the handler for the same id is still running waits
 *   for that run: it resolves `'duplicate'` if the run succeeds, and rejects with
 *   the same error if the run fails.
 * - If the handler fails, the error is rethrown to the caller and the id is NOT
 *   marked as handled, so a redelivery runs the handler again.
 *
 * State is kept in memory, so it does not survive a process restart.
 */
export function createProcessor(handler: Handler): Processor {
  const completed = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    if (completed.has(id)) {
      return 'duplicate';
    }

    const running = inFlight.get(id);
    if (running) {
      // Same event is already being handled: wait for that outcome.
      // If it fails, this rejects with the handler's error (never a success answer).
      await running;
      return 'duplicate';
    }

    const attempt = (async () => {
      await handler(event);
    })();
    inFlight.set(id, attempt);

    try {
      await attempt;
      completed.add(id);
      return 'processed';
    } finally {
      inFlight.delete(id);
    }
  };
}
