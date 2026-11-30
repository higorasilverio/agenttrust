export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps a handler so it runs at most once per event id.
 *
 * - The first call for an id runs the handler and resolves 'processed' on success.
 * - Later calls for an id that already succeeded resolve 'duplicate' without running the handler.
 * - Calls that arrive while the handler is still running wait for that run to finish:
 *   they resolve 'duplicate' if it succeeds and reject with its error if it fails.
 * - If the handler fails, the id is forgotten and rejects with the handler's error,
 *   so a redelivery of the event runs the handler again. A success is never reported
 *   for an event whose handler did not succeed.
 */
export function createProcessor(handler: Handler): Processor {
  // Per event id: the promise of the run (in flight or already succeeded).
  const runs = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const existing = runs.get(event.id);
    if (existing) {
      await existing;
      return 'duplicate';
    }

    // Registered synchronously, before any await, so concurrent calls see it.
    const run = (async () => {
      await handler(event);
    })();
    runs.set(event.id, run);

    try {
      await run;
      return 'processed';
    } catch (err) {
      runs.delete(event.id);
      throw err;
    }
  };
}
