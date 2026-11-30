export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps `handler` so it runs at most once per event id.
 *
 * - Successful events are remembered; later deliveries answer 'duplicate'.
 * - Failed events are NOT remembered, so a redelivery runs the handler again.
 * - Concurrent deliveries of an event still in flight wait for that attempt:
 *   they answer 'duplicate' if it succeeds and get its error if it fails.
 *   They never report success for a handler that did not succeed.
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
    if (pending) {
      await pending; // rethrows the handler's error if that attempt failed
      return 'duplicate';
    }

    // Wrapping in an async function turns synchronous throws into rejections.
    const attempt = (async () => {
      await handler(event);
    })();
    inFlight.set(id, attempt);

    try {
      await attempt;
      done.add(id);
      return 'processed';
    } finally {
      inFlight.delete(id);
    }
  };
}
