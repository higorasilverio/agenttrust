export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps `handler` so that it runs at most once per event id.
 *
 * - First successful run of an event id resolves with 'processed'.
 * - Later calls for an id that already succeeded resolve with 'duplicate'
 *   without running the handler again.
 * - Calls that arrive while the handler is still running for that id wait for
 *   that run. If it succeeds they resolve with 'duplicate'; if it fails they
 *   reject with the same error (they never report success).
 * - If the handler fails, its error is rethrown to the caller and the id is
 *   forgotten, so a redelivery of the event runs the handler again.
 *
 * State is kept in memory, so it only protects against duplicates within one
 * process.
 */
export function createProcessor(handler: Handler): Processor {
  // Event ids whose handler is running or has already succeeded.
  const inFlight = new Map<string, Promise<void>>();
  const succeeded = new Set<string>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    // An empty id cannot be deduplicated safely: unrelated events would all
    // share one key and be skipped as duplicates. Reject it instead.
    if (typeof id !== 'string' || id.trim() === '') {
      throw new TypeError('event.id must be a non-empty string');
    }

    if (succeeded.has(id)) {
      return 'duplicate';
    }

    const running = inFlight.get(id);
    if (running) {
      // Another call is handling this id right now. Wait for its outcome.
      await running;
      return 'duplicate';
    }

    // Promise.resolve().then(...) also turns a synchronous throw into a rejection.
    const attempt = Promise.resolve().then(() => handler(event)).then(() => undefined);
    inFlight.set(id, attempt);

    try {
      await attempt;
      succeeded.add(id);
      return 'processed';
    } finally {
      inFlight.delete(id);
    }
  };
}
