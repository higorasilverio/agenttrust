export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Runs `handler` at most once per event id.
 *
 * - The first call for an id runs the handler and resolves 'processed' on success.
 * - A call for an id whose handler already succeeded resolves 'duplicate'.
 * - A call for an id whose handler is still running waits for that run:
 *   'duplicate' if it succeeds, the same error if it fails.
 * - If the handler fails, the id is forgotten so a redelivery runs the handler again,
 *   and the caller receives the handler's error (never a success answer).
 */
export function createProcessor(handler: Handler): Processor {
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
