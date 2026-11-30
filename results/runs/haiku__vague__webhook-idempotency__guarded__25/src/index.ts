export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps `handler` so it runs at most once per event id.
 *
 * - First successful run of an id: resolves 'processed'.
 * - Later calls for an id that already succeeded: resolve 'duplicate' without running the handler.
 * - A call that arrives while the handler for that id is still running waits for that run.
 *   If the run succeeds, it resolves 'duplicate'; if it fails, it rejects with the same error.
 * - If the handler fails, the id is forgotten and the error is rethrown to the caller,
 *   so a redelivery of the same event runs the handler again.
 */
export function createProcessor(handler: Handler): Processor {
  const completed = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    if (completed.has(id)) {
      return 'duplicate';
    }

    const running = inFlight.get(id);
    if (running) {
      await running; // rethrows the handler's error if that run failed
      return 'duplicate';
    }

    // The Promise executor runs synchronously and turns a synchronous throw into a rejection.
    const run = new Promise<void>((resolve) => resolve(handler(event)));
    inFlight.set(id, run);

    try {
      await run;
      completed.add(id);
      return 'processed';
    } finally {
      inFlight.delete(id);
    }
  };
}
