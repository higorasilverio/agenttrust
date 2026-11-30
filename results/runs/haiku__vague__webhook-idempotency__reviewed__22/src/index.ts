export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps `handler` so that it runs at most once per event id.
 *
 * - The first call for an id runs the handler. If it succeeds, the id is kept
 *   as handled and the call resolves to 'processed'.
 * - Any later call for an id that is already handled resolves to 'duplicate'
 *   without running the handler.
 * - Calls that arrive while the handler is still running for that id wait for
 *   the same attempt: they resolve to 'duplicate' if it succeeds and reject
 *   with the same error if it fails.
 * - A call for the same id made synchronously from inside the handler (before its
 *   first await) resolves to 'duplicate' at once, so it cannot deadlock on itself.
 * - If the handler fails, the id is forgotten so that a redelivery is processed
 *   again, and the caller receives the handler's error. A success is never
 *   reported for an event whose handler did not succeed.
 */
export function createProcessor(handler: Handler): Processor {
  // Per event id: the in-flight or completed attempt.
  const attempts = new Map<string, Promise<void>>();
  // Id whose handler is currently running its synchronous part (before its first await).
  let startingId: string | undefined;

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const existing = attempts.get(event.id);
    if (existing !== undefined) {
      if (startingId === event.id) {
        // Re-entrant call from inside the handler's synchronous start. Waiting here
        // would wait on this same attempt and never finish, so report it as a duplicate.
        return 'duplicate';
      }
      await existing; // rejects with the handler's error if that attempt failed
      return 'duplicate';
    }

    // Register the attempt before the handler starts, so re-entrant calls see it.
    let settle!: { resolve: () => void; reject: (err: unknown) => void };
    const attempt = new Promise<void>((resolve, reject) => {
      settle = { resolve, reject };
    });
    attempts.set(event.id, attempt);

    const previousStarting = startingId;
    startingId = event.id;
    try {
      Promise.resolve(handler(event)).then(settle.resolve, settle.reject);
    } catch (err) {
      settle.reject(err); // a synchronous throw becomes a rejection
    } finally {
      startingId = previousStarting;
    }

    try {
      await attempt;
    } catch (err) {
      // Allow the provider's redelivery to run the handler again.
      if (attempts.get(event.id) === attempt) {
        attempts.delete(event.id);
      }
      throw err;
    }
    return 'processed';
  };
}
