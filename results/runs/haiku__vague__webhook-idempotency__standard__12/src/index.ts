export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Creates a processor that runs `handler` at most once per event id.
 *
 * - Successful handling is recorded; later calls with the same id return 'duplicate'.
 * - If the handler fails, the event is NOT recorded and the handler's error is
 *   rethrown, so a redelivery will run the handler again.
 * - Concurrent calls with the same id share the in-flight attempt: they resolve
 *   'duplicate' if it succeeds and receive its error if it fails.
 */
export function createProcessor(handler: Handler): Processor {
  const completed = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    const id = event.id;

    if (completed.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending) {
      await pending;
      return 'duplicate';
    }

    const attempt = (async () => {
      await handler(event);
    })();
    inFlight.set(id, attempt);

    try {
      await attempt;
      completed.add(id);
      return 'processed';
    } finally {
      inFlight.delete(id);
    }
  };
}
