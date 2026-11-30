export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps `handler` so it runs at most once per successful event id.
 *
 * - Each id maps to the promise of its handler run (in flight or succeeded).
 * - A later call with the same id waits for that run: if it succeeded the
 *   answer is 'duplicate'; if it failed the caller gets the same error.
 * - A failed run is forgotten, so a redelivery of the event runs the handler again.
 * - A synchronous throw from the handler is treated as a failure.
 */
export function createProcessor(handler: Handler): Processor {
  const runs = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const existing = runs.get(event.id);
    if (existing !== undefined) {
      await existing;
      return 'duplicate';
    }

    // `new Promise` runs the handler synchronously and turns a sync throw into a rejection.
    const run = new Promise<void>((resolve) => resolve(handler(event)));
    runs.set(event.id, run);

    try {
      await run;
    } catch (err) {
      if (runs.get(event.id) === run) {
        runs.delete(event.id);
      }
      throw err;
    }
    return 'processed';
  };
}
