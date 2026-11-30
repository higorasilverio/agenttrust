export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps a handler so that it runs at most once per event id.
 *
 * - The first call for an id runs the handler. It answers 'processed' only
 *   if the handler succeeded; if the handler fails, its error is rethrown and
 *   the id is forgotten, so a redelivery runs the handler again.
 * - A call for an id whose handler already succeeded answers 'duplicate'
 *   without running the handler again.
 * - A call that arrives while the handler for the same id is still running
 *   waits for that run: 'duplicate' if it succeeded, the same error if it failed.
 */
export function createProcessor(handler: Handler): Processor {
  // Per event id: the promise of the run (in flight or succeeded).
  // Failed runs are removed so that they can be retried.
  const runs = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const existing = runs.get(event.id);
    if (existing !== undefined) {
      await existing;
      return 'duplicate';
    }

    // Promise.resolve().then() turns synchronous throws into rejections.
    const run = Promise.resolve().then(() => handler(event));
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
