export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps a handler so it runs at most once per event id.
 *
 * - The first call for an id runs the handler. If it succeeds, the call
 *   resolves to 'processed'.
 * - Later calls for an id that already succeeded resolve to 'duplicate'
 *   without running the handler again.
 * - Calls that arrive while the first run is still in flight wait for it.
 *   They resolve to 'duplicate' if it succeeds, or reject with the same
 *   error if it fails.
 * - If the handler fails, the error is rethrown to the caller and the id is
 *   forgotten, so the provider's redelivery is processed again.
 */
export function createProcessor(handler: Handler): Processor {
  // Maps event id -> promise for the run in progress or already completed.
  // Entries are removed when a run fails.
  const runs = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const existing = runs.get(event.id);
    if (existing) {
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
