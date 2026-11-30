export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Creates a processor that runs `handler` at most once per event id.
 *
 * - A successful handler marks the id as done; later calls return 'duplicate'.
 * - A failing handler leaves the id unmarked and its error is thrown to the
 *   caller, so a redelivered event is processed again.
 * - A call that arrives while the same id is still being handled waits for that
 *   attempt: it returns 'duplicate' if the attempt succeeds and rethrows the
 *   same error if it fails. It never reports success for a failed handler.
 */
export function createProcessor(handler: Handler): Processor {
  const done = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    if (done.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending !== undefined) {
      await pending;
      return 'duplicate';
    }

    // Mark the id as done inside the same promise that represents the attempt,
    // so waiters observe `done` before they resume.
    const attempt = (async () => {
      await handler(event);
      done.add(id);
    })();

    inFlight.set(id, attempt);
    try {
      await attempt;
      return 'processed';
    } finally {
      inFlight.delete(id);
    }
  };
}
