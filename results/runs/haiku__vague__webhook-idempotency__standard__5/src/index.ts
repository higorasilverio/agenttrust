export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps `handler` so it runs at most once per event id.
 *
 * - The first call for an id runs the handler and resolves 'processed'.
 * - Calls for an id whose handler already succeeded resolve 'duplicate'.
 * - Calls that arrive while the handler is still running wait for that run
 *   and then resolve 'duplicate' (or reject with the same error if it fails).
 * - If the handler fails, the id is forgotten so the provider's redelivery can
 *   run the handler again, and the caller receives the handler's error.
 *   A caller never gets a success answer for an event whose handler failed.
 */
export function createProcessor(handler: Handler): Processor {
  // event id -> promise of the handler run for that id (in flight or succeeded)
  const runs = new Map<string, Promise<void>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    const existing = runs.get(event.id);
    if (existing !== undefined) {
      await existing; // rethrows if the run that we are waiting on failed
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
    runs.set(event.id, run);

    try {
      await run;
      return 'processed';
    } catch (error) {
      // Forget the failed run so a redelivery can process the event again.
      if (runs.get(event.id) === run) {
        runs.delete(event.id);
      }
      throw error;
    }
  };
}
