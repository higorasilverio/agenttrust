import { AsyncLocalStorage } from 'node:async_hooks';

export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Maps event id -> promise of the handler run for that id.
  // Entries stay while the handler is running and after it succeeds.
  // A failed run is removed so the provider's redelivery can run it again.
  const runs = new Map<string, Promise<void>>();

  // Ids whose handler is on the current async call chain. Used to detect a
  // handler that calls process() again for the same event (re-entry), which
  // must not wait on its own run (that would deadlock) and must not re-run it.
  const chain = new AsyncLocalStorage<ReadonlySet<string>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const ancestors = chain.getStore() ?? new Set<string>();
    if (ancestors.has(event.id)) {
      // Re-entrant call from inside this event's own handler.
      return 'duplicate';
    }

    const existing = runs.get(event.id);
    if (existing) {
      // Already running or already done: wait for that run.
      // If it failed, this rejects too, so no success is reported.
      await existing;
      return 'duplicate';
    }

    const run = chain.run(new Set(ancestors).add(event.id), async () => {
      await handler(event);
    });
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
