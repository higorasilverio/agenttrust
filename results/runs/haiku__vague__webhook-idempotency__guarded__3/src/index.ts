export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps a handler so each event id runs it at most once successfully.
 *
 * - An event whose handler is still running is tracked, so a concurrent
 *   redelivery waits for that run instead of starting a second one.
 * - If the handler succeeds, the id is recorded and later deliveries return 'duplicate'.
 * - If the handler fails, the id is forgotten and the error is rethrown to every
 *   caller waiting on that run, so the provider can redeliver and it will be retried.
 */
export function createProcessor(handler: Handler): Processor {
  // Event id -> promise of the handler run for that id (pending or succeeded).
  // Failed runs are removed, so they are never reported as handled.
  const runs = new Map<string, Promise<void>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    const existing = runs.get(event.id);
    if (existing !== undefined) {
      // Waits for an in-flight run, or rethrows its error if it failed.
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
      if (runs.get(event.id) === run) {
        runs.delete(event.id);
      }
      throw error;
    }
    return 'processed';
  };
}
