export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Runs `handler` at most once per event id.
 *
 * - Successful events are remembered; later calls with the same id return 'duplicate'.
 * - Failed events are forgotten, so a redelivery runs the handler again.
 * - Concurrent calls for the same id share one in-flight handler run. They wait for
 *   it: they get 'duplicate' if it succeeds and the same error if it fails.
 */
export function createProcessor(handler: Handler): Processor {
  const runs = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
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
      if (runs.get(event.id) === run) {
        runs.delete(event.id);
      }
      throw error;
    }
    return 'processed';
  };
}
