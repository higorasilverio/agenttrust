import { AsyncLocalStorage } from 'node:async_hooks';

export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps a handler so that it runs at most once per event id.
 *
 * - The first call for an id runs the handler and resolves 'processed' on success.
 * - Any call for an id that has already succeeded resolves 'duplicate' without running the handler.
 * - Calls that arrive while the handler is still running wait for that run to finish:
 *   they resolve 'duplicate' if it succeeded, or reject with the same error if it failed.
 *   The handler is never run twice concurrently for the same id.
 * - A call for an id made from inside that id's own handler (re-entrant) rejects immediately.
 *   It cannot wait (the handler would deadlock on itself) and cannot answer 'duplicate'
 *   (the handler has not succeeded yet).
 * - If the handler fails, the id is forgotten so a later redelivery runs the handler again,
 *   and the caller receives the handler's error (never a success answer).
 */
export function createProcessor(handler: Handler): Processor {
  // Per event id: the in-flight or completed run. Entries are removed on failure.
  const runs = new Map<string, Promise<void>>();
  // Ids whose handler is running in the current async call chain.
  const chain = new AsyncLocalStorage<ReadonlySet<string>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    if (chain.getStore()?.has(event.id)) {
      throw new Error(`re-entrant delivery of event ${event.id} while its handler is running`);
    }

    const existing = runs.get(event.id);
    if (existing) {
      await existing; // rejects with the original error if that run failed
      return 'duplicate';
    }

    const ids = new Set(chain.getStore() ?? []);
    ids.add(event.id);

    // Register synchronously, before the handler starts, so no concurrent call can miss it.
    const run = (async () => {
      await chain.run(ids, () => handler(event));
    })();
    runs.set(event.id, run);

    try {
      await run;
      return 'processed';
    } catch (err) {
      // Allow a redelivery of this event to be retried.
      if (runs.get(event.id) === run) runs.delete(event.id);
      throw err;
    }
  };
}
