export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps a handler so that it runs at most once per event id.
 *
 * - The first call for an id runs the handler. If it succeeds, the call
 *   resolves with 'processed'.
 * - Later calls for an id whose handler already succeeded resolve with 'duplicate'
 *   without running the handler again.
 * - Calls that arrive while the handler is still running share its outcome:
 *   they resolve 'duplicate' if it succeeds and reject with its error if it fails.
 * - If the handler fails, its error is rethrown to the caller and the id is
 *   forgotten, so a redelivery of the same event runs the handler again.
 */
export function createProcessor(handler: Handler): Processor {
  // Maps event id -> promise of the handler run for that id.
  // An entry exists only while a run is in flight or after it has succeeded.
  const runs = new Map<string, Promise<void>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    const existing = runs.get(event.id);
    if (existing !== undefined) {
      // Waits for the earlier run. Rejects if that run failed, so a caller
      // never receives a success answer for a failed handler.
      await existing;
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
      if (runs.get(event.id) === run) {
        runs.delete(event.id);
      }
      throw error;
    }
  };
}
