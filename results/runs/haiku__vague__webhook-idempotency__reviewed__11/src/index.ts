import { AsyncLocalStorage } from 'node:async_hooks';

export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps `handler` so that it runs at most once per event id.
 *
 * - Successful handler run: the id is remembered and `'processed'` is returned.
 * - Later calls for the same id: `'duplicate'` is returned without running the handler.
 * - Concurrent calls for an id that is still in flight wait for that run. They answer
 *   `'duplicate'` if it succeeds and receive the same error if it fails.
 * - Re-entrant calls (made from inside the handler for the same id) are rejected with an
 *   error. They cannot wait for the run they are part of, and answering `'duplicate'`
 *   would report success for an event whose handler has not finished.
 * - Failed handler run: the id is forgotten, the handler's error is rethrown, and a
 *   later redelivery of the same event runs the handler again.
 *
 * State is held in memory for the lifetime of the processor.
 */
export function createProcessor(handler: Handler): Processor {
  const seen = new Map<string, Promise<void>>();
  // Ids whose handler is currently executing in this async context.
  const running = new AsyncLocalStorage<ReadonlySet<string>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    const enclosing = running.getStore();
    if (enclosing?.has(event.id)) {
      throw new Error(`re-entrant delivery of event ${event.id} while its handler is running`);
    }

    const existing = seen.get(event.id);
    if (existing) {
      await existing;
      return 'duplicate';
    }

    let resolveRun!: () => void;
    let rejectRun!: (err: unknown) => void;
    const run = new Promise<void>((res, rej) => {
      resolveRun = res;
      rejectRun = rej;
    });
    // Register before invoking the handler so that any call made during the run sees it.
    seen.set(event.id, run);

    const scope = new Set(enclosing ?? []);
    scope.add(event.id);
    running.run(scope, () => {
      try {
        Promise.resolve(handler(event)).then(resolveRun, rejectRun);
      } catch (err) {
        rejectRun(err);
      }
    });

    try {
      await run;
    } catch (err) {
      if (seen.get(event.id) === run) {
        seen.delete(event.id);
      }
      throw err;
    }
    return 'processed';
  };
}
