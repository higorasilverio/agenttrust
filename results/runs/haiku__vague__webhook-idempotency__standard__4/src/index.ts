export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps a handler so it runs at most once per event id.
 *
 * - The first call for an id runs the handler. If it succeeds, the id is
 *   remembered and the call resolves to 'processed'.
 * - A call for an id that already succeeded resolves to 'duplicate'
 *   without running the handler.
 * - A call for an id whose handler is still running waits for that run.
 *   It resolves to 'duplicate' if the run succeeds, and rejects with the
 *   same error if the run fails. It never reports success on its own.
 * - If the handler fails, the id is forgotten and the error is thrown to
 *   the caller, so a redelivered event is processed again.
 *
 * State is kept in memory, so it only covers a single process.
 */
export function createProcessor(handler: Handler): Processor {
  // Maps event id -> the run for that id (in flight or succeeded).
  const runs = new Map<string, Promise<void>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    const existing = runs.get(event.id);
    if (existing !== undefined) {
      await existing; // rejects with the handler's error if that run failed
      return 'duplicate';
    }

    // Wrap in a promise so a synchronous throw becomes a rejection.
    const run = Promise.resolve().then(() => handler(event));
    runs.set(event.id, run);

    try {
      await run;
      return 'processed';
    } catch (error) {
      // Forget the failed run so the provider's redelivery can retry it.
      if (runs.get(event.id) === run) {
        runs.delete(event.id);
      }
      throw error;
    }
  };
}
