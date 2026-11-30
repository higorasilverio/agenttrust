export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps a handler so it runs at most once per event id.
 *
 * - A completed event returns 'duplicate' without running the handler again.
 * - An event whose handler is still running: the caller waits for that run.
 *   If it succeeds the caller gets 'duplicate'; if it fails the caller gets the same error.
 * - If the handler fails, the event is forgotten so a redelivery can process it again,
 *   and the caller receives the handler's error (never a success).
 */
export function createProcessor(handler: Handler): Processor {
  // Maps event id -> promise of the handler run (pending or succeeded).
  const runs = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const existing = runs.get(event.id);
    if (existing) {
      await existing; // rethrows the handler's error if that run failed
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
    runs.set(event.id, run);

    try {
      await run;
    } catch (error) {
      // Forget the failed run only if it is still the current one, so a redelivery can retry.
      if (runs.get(event.id) === run) {
        runs.delete(event.id);
      }
      throw error;
    }
    return 'processed';
  };
}
