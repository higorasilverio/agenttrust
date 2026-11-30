export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps `handler` so it runs at most once per event id.
 *
 * - First successful run of an id resolves `'processed'`.
 * - Any later call for an id that already succeeded resolves `'duplicate'`.
 * - Calls that arrive while the handler is still running for the same id wait
 *   for that run. They resolve `'duplicate'` if it succeeds and reject with the
 *   same error if it fails (they never report success for a failed run).
 * - If the handler fails, the id is forgotten so a redelivery runs it again,
 *   and the caller receives the handler's error unchanged.
 */
export function createProcessor(handler: Handler): Processor {
  // id -> in-flight run, or 'done' once the handler has succeeded.
  const state = new Map<string, Promise<void> | 'done'>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const existing = state.get(event.id);

    if (existing === 'done') {
      return 'duplicate';
    }
    if (existing !== undefined) {
      // Another call is running this event; share its outcome.
      await existing;
      return 'duplicate';
    }

    // Register the run synchronously, before any await, so concurrent calls see it.
    const run: Promise<void> = (async () => {
      await handler(event);
    })();
    state.set(event.id, run);

    try {
      await run;
    } catch (error) {
      // Failed: forget the id so the provider's redelivery can run the handler again.
      if (state.get(event.id) === run) {
        state.delete(event.id);
      }
      throw error;
    }

    state.set(event.id, 'done');
    return 'processed';
  };
}
