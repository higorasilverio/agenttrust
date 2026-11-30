export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Creates a processor that runs `handler` at most once per event id.
 *
 * - The first run that succeeds answers 'processed'.
 * - Later calls for an id whose run succeeded answer 'duplicate'.
 * - Calls that arrive while a run is still in flight wait for it and share
 *   its outcome: 'duplicate' if it succeeded, the handler's error if it failed.
 * - If the handler fails, the id is forgotten, so a redelivery runs the handler
 *   again, and every caller of the failed run receives the error (never a success).
 */
export function createProcessor(handler: Handler): Processor {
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
      return 'processed';
    } catch (err) {
      if (runs.get(event.id) === run) runs.delete(event.id);
      throw err;
    }
  };
}
