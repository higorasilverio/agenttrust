export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Event ids whose handler has already succeeded.
  const handled = new Set<string>();
  // Event ids whose handler is currently running, keyed to that attempt's outcome.
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const { id } = event;

    if (handled.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending) {
      // Another delivery of the same event is being handled right now.
      // Wait for that attempt: success means it's a duplicate, failure is
      // propagated so this caller never reports success for unhandled work.
      await pending;
      return 'duplicate';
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
      // On failure the id is not marked handled, so a redelivery can retry.
      inFlight.delete(id);
    }
  };
}
