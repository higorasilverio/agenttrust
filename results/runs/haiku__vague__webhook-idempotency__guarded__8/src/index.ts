export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Runs `handler` at most once per event id.
 *
 * - A new event runs the handler and resolves to 'processed'.
 * - An event whose handler already succeeded resolves to 'duplicate'
 *   without running the handler again.
 * - An event whose handler is still running is not run again; concurrent
 *   callers wait for that run. If it succeeds they get 'duplicate'; if it
 *   fails they get the same error.
 * - If the handler fails, the error is thrown to the caller and the event
 *   is forgotten, so a redelivery runs the handler again.
 */
export function createProcessor(handler: Handler): Processor {
  // Event id -> the run that is in flight or has succeeded.
  const runs = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const existing = runs.get(event.id);
    if (existing !== undefined) {
      await existing;
      return 'duplicate';
    }

    // Register the run synchronously, before any await, so concurrent
    // calls for the same id always see it.
    const run = (async () => {
      await handler(event);
    })();
    runs.set(event.id, run);

    try {
      await run;
    } catch (error) {
      // Only forget the event if this run is still the registered one.
      if (runs.get(event.id) === run) {
        runs.delete(event.id);
      }
      throw error;
    }
    return 'processed';
  };
}
