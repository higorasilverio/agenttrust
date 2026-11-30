export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Runs `handler` at most once per event id.
 *
 * - The first call for an id runs the handler. If it succeeds, the id is
 *   remembered and the call resolves to 'processed'.
 * - If the handler fails (sync throw or rejected promise), the id is forgotten
 *   so the provider's redelivery can run it again, and the caller gets the
 *   handler's error.
 * - A call for an id that is already done resolves to 'duplicate' without
 *   running the handler.
 * - A call for an id whose handler is still running waits for that run: it
 *   resolves to 'duplicate' if the run succeeds, and rejects with the same
 *   error if the run fails. It never reports success for a failed event.
 */
export function createProcessor(handler: Handler): Processor {
  // Maps event id -> promise of the in-flight or completed handler run.
  const runs = new Map<string, Promise<void>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    const existing = runs.get(event.id);
    if (existing !== undefined) {
      await existing;
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
    runs.set(event.id, run);

    try {
      await run;
    } catch (error) {
      // Forget the failed run so a redelivery can be processed again.
      if (runs.get(event.id) === run) {
        runs.delete(event.id);
      }
      throw error;
    }
    return 'processed';
  };
}
