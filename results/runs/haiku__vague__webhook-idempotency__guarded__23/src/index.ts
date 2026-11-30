export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps a handler so that it runs at most once per event id.
 *
 * - The first call for an id runs the handler. If it succeeds, the call
 *   resolves to 'processed'.
 * - If the handler fails, the error is rethrown to the caller and the id is
 *   forgotten, so a redelivery of the same event runs the handler again.
 * - A later call for an id that already succeeded resolves to 'duplicate'.
 * - A call for an id whose first attempt is still running waits for that
 *   attempt. It resolves to 'duplicate' if the attempt succeeds, and rejects
 *   with the same error if it fails. A caller never gets success for an event
 *   whose handler did not succeed.
 */
export function createProcessor(handler: Handler): Processor {
  const attempts = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const existing = attempts.get(event.id);
    if (existing !== undefined) {
      await existing;
      return 'duplicate';
    }

    const attempt = (async () => {
      await handler(event);
    })();
    attempts.set(event.id, attempt);

    try {
      await attempt;
      return 'processed';
    } catch (error) {
      if (attempts.get(event.id) === attempt) {
        attempts.delete(event.id);
      }
      throw error;
    }
  };
}
