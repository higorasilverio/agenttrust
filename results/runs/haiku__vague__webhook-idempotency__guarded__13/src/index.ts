export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Creates a processor that runs `handler` at most once per event id.
 *
 * - The first call for an id runs the handler and resolves 'processed'.
 * - A call for an id that already succeeded resolves 'duplicate' without running the handler.
 * - A call for an id whose handler is still running waits for that run:
 *   it resolves 'duplicate' if the run succeeds, or rejects with the same error if it fails.
 * - If the handler fails, the id is forgotten so a later redelivery runs the handler again,
 *   and the failure is returned to the caller (never a success answer).
 */
export function createProcessor(handler: Handler): Processor {
  // id -> promise of the run in progress or already completed successfully.
  const runs = new Map<string, Promise<void>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    const existing = runs.get(event.id);
    if (existing !== undefined) {
      // Already handled, or being handled right now. Either way, wait for the outcome:
      // a rejection propagates the handler's error; a resolution means it succeeded.
      await existing;
      return 'duplicate';
    }

    // Register synchronously (before any await) so concurrent calls see this run.
    const run = (async () => {
      await handler(event);
    })();
    runs.set(event.id, run);

    try {
      await run;
      return 'processed';
    } catch (error) {
      // Failed: allow the provider's redelivery to run the handler again.
      if (runs.get(event.id) === run) {
        runs.delete(event.id);
      }
      throw error;
    }
  };
}
