export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Creates a processor that runs `handler` at most once per event id.
 *
 * - Returns 'processed' when the handler ran and succeeded.
 * - Returns 'duplicate' when the event id was already handled successfully.
 * - If the handler fails, the error is rethrown to the caller and the id is
 *   released, so a redelivered event is handled again.
 * - Callers that arrive while the same id is still being handled wait for that
 *   attempt: they get 'duplicate' if it succeeds, or the same error if it fails.
 */
export function createProcessor(handler: Handler): Processor {
  // Maps event id -> the in-flight or completed attempt for that id.
  // Entries are removed on failure so the provider's redelivery can retry.
  const attempts = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const existing = attempts.get(event.id);
    if (existing !== undefined) {
      await existing; // rethrows if that attempt failed
      return 'duplicate';
    }

    // The handler must not start until the attempt is registered above, so a
    // re-entrant process() call for the same id (made from inside the handler)
    // sees the in-flight attempt instead of starting a second one.
    const attempt = (async () => {
      await Promise.resolve();
      await handler(event);
    })();
    attempts.set(event.id, attempt);

    try {
      await attempt;
    } catch (err) {
      if (attempts.get(event.id) === attempt) {
        attempts.delete(event.id);
      }
      throw err;
    }
    return 'processed';
  };
}
