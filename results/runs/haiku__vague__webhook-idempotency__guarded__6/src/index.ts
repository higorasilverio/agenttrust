export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Runs `handler` at most once per event id.
 *
 * - First delivery of an id runs the handler. If it succeeds, the answer is
 *   'processed'. If it fails, the handler's error is thrown to the caller and
 *   the id is forgotten, so a redelivery runs the handler again.
 * - A delivery of an id whose handler already succeeded answers 'duplicate'
 *   without running the handler.
 * - A delivery that arrives while the handler for the same id is still running
 *   waits for that run. It answers 'duplicate' if the run succeeds and gets the
 *   same error if the run fails. It never answers success for a failed run.
 */
export function createProcessor(handler: Handler): Processor {
  // event id -> outcome of the handler run for that id.
  // A failed run is removed, so only in-flight or succeeded runs remain.
  const runs = new Map<string, Promise<void>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    const existing = runs.get(event.id);
    if (existing !== undefined) {
      await existing; // rethrows the handler's error if that run failed
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event); // a synchronous throw becomes a rejection here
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
