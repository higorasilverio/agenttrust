export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Creates a processor that runs `handler` at most once per event id.
 *
 * - First delivery of an id runs the handler and resolves 'processed'.
 * - A delivery of an id whose handler already succeeded resolves 'duplicate'
 *   without calling the handler again.
 * - A delivery of an id whose handler is still running waits for that run:
 *   it resolves 'duplicate' if the run succeeds, or rejects with the same error if it fails.
 * - If the handler fails, the error is thrown to the caller and the id is
 *   forgotten, so a redelivery runs the handler again.
 */
export function createProcessor(handler: Handler): Processor {
  // Maps event id -> promise of the handler run for that id.
  // Entries are removed when the run fails, so they never report success for a failed run.
  const runs = new Map<string, Promise<void>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    const existing = runs.get(event.id);
    if (existing !== undefined) {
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
    } catch (error) {
      if (runs.get(event.id) === run) {
        runs.delete(event.id);
      }
      throw error;
    }
  };
}
