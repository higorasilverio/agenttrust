export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps `handler` so that it runs at most once per event id.
 *
 * - The first call for an id runs the handler. If it succeeds, the id is
 *   remembered and the call resolves to 'processed'.
 * - If the handler fails, the id is NOT remembered and the error is rethrown,
 *   so a redelivery of the same event will run the handler again.
 * - A call for an id that is already handled resolves to 'duplicate'.
 * - A call that arrives while the handler for the same id is still running
 *   waits for that run. It resolves to 'duplicate' if the run succeeds, and
 *   rejects with the same error if the run fails. It never reports success
 *   for a run that did not succeed.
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
    if (pending) {
      await pending;
      return 'duplicate';
    }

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
