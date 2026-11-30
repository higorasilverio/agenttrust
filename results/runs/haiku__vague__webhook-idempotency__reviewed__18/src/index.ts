export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps `handler` so that it runs at most once per event id.
 *
 * - An event whose handler succeeded is answered with 'duplicate' on every later call.
 * - A handler failure is re-thrown to the caller and the event is NOT recorded,
 *   so a redelivery runs the handler again.
 * - Concurrent calls for an event that is still being handled wait for that attempt:
 *   they answer 'duplicate' if it succeeds, or receive the same error if it fails.
 */
export function createProcessor(handler: Handler): Processor {
  const completed = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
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
