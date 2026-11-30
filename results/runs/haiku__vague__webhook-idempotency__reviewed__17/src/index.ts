export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps `handler` so that it runs at most once per successfully handled event id.
 *
 * - An event whose handler succeeded is answered with 'duplicate' on every later call.
 * - If the handler fails, the error is propagated to the caller, the event id is NOT
 *   recorded as handled, and a later delivery runs the handler again.
 * - A delivery that arrives while the same id is still being handled waits for that
 *   attempt: it answers 'duplicate' if the attempt succeeded, or rethrows the same
 *   error if it failed. It never answers success for a handler that did not succeed.
 */
export function createProcessor(handler: Handler): Processor {
  const handled = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    if (handled.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending) {
      await pending;
      return 'duplicate';
    }

    const attempt = Promise.resolve().then(() => handler(event));
    inFlight.set(id, attempt);
    try {
      await attempt;
      handled.add(id);
      return 'processed';
    } finally {
      inFlight.delete(id);
    }
  };
}
