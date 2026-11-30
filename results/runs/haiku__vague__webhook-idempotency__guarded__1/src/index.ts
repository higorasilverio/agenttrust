export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Creates a processor that runs `handler` at most once per event id.
 *
 * - The first call for an id runs the handler. If it succeeds, the call
 *   resolves to 'processed'.
 * - Later calls for an id whose handler succeeded resolve to 'duplicate'
 *   without running the handler again.
 * - Calls that arrive while the handler is still running wait for that run.
 *   They resolve to 'duplicate' only if it succeeds; otherwise they reject
 *   with the same error.
 * - If the handler fails, the caller receives the error and the id is
 *   forgotten, so a redelivered event is processed again.
 */
export function createProcessor(handler: Handler): Processor {
  // Maps event id -> the in-flight or completed handler run for that id.
  const runs = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const existing = runs.get(event.id);
    if (existing !== undefined) {
      // Waits for the earlier run. Rejects if that run failed.
      await existing;
      return 'duplicate';
    }

    // Deferred so that a synchronous throw from the handler becomes a rejection.
    const run = Promise.resolve().then(() => handler(event));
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
