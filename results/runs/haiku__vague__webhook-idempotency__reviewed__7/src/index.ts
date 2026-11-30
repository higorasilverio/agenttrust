export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps `handler` so that it runs at most once per event id.
 *
 * - The first call for an id runs the handler. If it succeeds, the id is
 *   remembered and the call resolves to 'processed'.
 * - A call for an id that already succeeded resolves to 'duplicate' without
 *   running the handler.
 * - If the handler fails, the id is forgotten so a redelivery can run it
 *   again, and the caller receives the handler's error (never a success).
 * - Concurrent calls for an id whose handler is still running wait for that
 *   attempt: they resolve to 'duplicate' if it succeeds, and reject with the
 *   same error if it fails.
 */
export function createProcessor(handler: Handler): Processor {
  // Event ids whose handler is running or has succeeded.
  const attempts = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const existing = attempts.get(event.id);
    if (existing !== undefined) {
      await existing; // rejects with the original error if that attempt failed
      return 'duplicate';
    }

    const attempt = Promise.resolve().then(() => handler(event));
    attempts.set(event.id, attempt);

    try {
      await attempt;
    } catch (err) {
      // Only forget the id if it still maps to this failed attempt.
      if (attempts.get(event.id) === attempt) {
        attempts.delete(event.id);
      }
      throw err;
    }
    return 'processed';
  };
}
