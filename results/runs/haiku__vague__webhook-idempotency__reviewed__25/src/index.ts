export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Event ids whose handler has completed successfully.
  const completed = new Set<string>();
  // Event ids whose handler is currently running, so concurrent deliveries
  // of the same event wait for the first attempt instead of running again.
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    if (completed.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending !== undefined) {
      // Wait for the running attempt. If it fails, its error propagates here
      // too, so this caller never reports success for an unhandled event.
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
      // On failure the id is not marked completed, so a redelivery retries it.
      inFlight.delete(id);
    }
  };
}
