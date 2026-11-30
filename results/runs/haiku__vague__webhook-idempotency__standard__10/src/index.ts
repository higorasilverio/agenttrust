export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Creates a processor that runs `handler` at most once per event id.
 *
 * - The first call for an id runs the handler and resolves to 'processed'.
 * - Calls for an id that already succeeded resolve to 'duplicate' without
 *   running the handler again.
 * - Calls that arrive while the handler is still running for that id wait for
 *   that run: they resolve to 'duplicate' if it succeeds, or reject with the
 *   same error if it fails. They never report success for a failed run.
 * - If the handler fails, the id is forgotten so a later redelivery can retry it,
 *   and the handler's error is rethrown to the caller.
 */
export function createProcessor(handler: Handler): Processor {
  // Maps event id -> promise of the run for that id. An entry is removed when its run fails.
  const runs = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const existing = runs.get(event.id);
    if (existing) {
      await existing; // rejects with the handler's error if that run failed
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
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
