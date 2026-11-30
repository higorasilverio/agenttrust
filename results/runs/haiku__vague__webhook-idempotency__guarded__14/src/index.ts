export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps `handler` so that it runs at most once per event id.
 *
 * - An event whose handler succeeded is answered with 'duplicate' on later calls.
 * - An event whose handler failed is NOT recorded as handled, so the error is
 *   rethrown to the caller and a later delivery runs the handler again.
 * - If a delivery arrives while another attempt for the same id is still running,
 *   it waits for that attempt: 'duplicate' if it succeeded, otherwise it tries itself.
 */
export function createProcessor(handler: Handler): Processor {
  const handled = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    for (;;) {
      if (handled.has(id)) return 'duplicate';

      const pending = inFlight.get(id);
      if (!pending) break;

      try {
        await pending;
      } catch {
        // The other attempt failed; its caller receives that error. Loop and try ourselves.
      }
    }

    const attempt = (async () => {
      await handler(event);
    })();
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
