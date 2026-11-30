export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps a handler so that it runs at most once per event id.
 *
 * - The first call for an id runs the handler. If it succeeds, the id is
 *   remembered and the call resolves to 'processed'.
 * - A call for an id that is already handled (or currently being handled)
 *   does not run the handler again. It waits for the in-flight run, if any,
 *   and resolves to 'duplicate' only if that run succeeded. If that run
 *   failed, the duplicate call rejects with the same error.
 * - If the handler fails, the id is forgotten so the provider's redelivery
 *   runs the handler again, and the caller receives the handler's error.
 */
export function createProcessor(handler: Handler): Processor {
  // Maps event id -> promise of the run that is in flight or has succeeded.
  // Entries for failed runs are removed so that a retry can run again.
  const runs = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const existing = runs.get(event.id);
    if (existing) {
      await existing;
      return 'duplicate';
    }

    const run = (async () => {
      try {
        await handler(event);
      } catch (error) {
        runs.delete(event.id);
        throw error;
      }
    })();

    runs.set(event.id, run);
    await run;
    return 'processed';
  };
}
