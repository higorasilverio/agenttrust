export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps `handler` so that it runs at most once per event id.
 *
 * - Successful events are remembered; later deliveries answer 'duplicate'
 *   without running the handler again.
 * - If the handler fails, the failure is not remembered, so the provider's
 *   redelivery runs the handler again. The caller gets the handler's error.
 * - A delivery that arrives while the same event is still being handled waits
 *   for that attempt: it answers 'duplicate' if the attempt succeeds and gets
 *   the same error if it fails. It never gets a success for a failed attempt.
 */
export function createProcessor(handler: Handler): Processor {
  // Event ids whose handler is currently running, mapped to that attempt.
  const inFlight = new Map<string, Promise<void>>();
  // Event ids whose handler has completed successfully.
  const done = new Set<string>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    const id = event.id;

    if (done.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending) {
      await pending; // rethrows the in-flight attempt's error
      return 'duplicate';
    }

    // Promise.resolve().then(...) also turns synchronous throws into rejections.
    const attempt = Promise.resolve()
      .then(() => handler(event))
      .then(
        () => {
          done.add(id);
        },
        (err: unknown) => {
          throw err;
        },
      )
      .finally(() => {
        inFlight.delete(id);
      });

    inFlight.set(id, attempt);
    await attempt;
    return 'processed';
  };
}
