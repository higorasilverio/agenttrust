export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Event ids whose handler completed successfully.
  const done = new Set<string>();
  // Event ids whose handler is currently running. Concurrent deliveries wait
  // on this promise instead of running the handler a second time.
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    if (done.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending) {
      // Another attempt is running. If it succeeds, this delivery is a duplicate;
      // if it fails, its error is propagated so no success is reported.
      await pending;
      return 'duplicate';
    }

    const attempt = Promise.resolve().then(() => handler(event));
    inFlight.set(id, attempt);

    try {
      await attempt;
      done.add(id);
      return 'processed';
    } finally {
      // On failure the id is not marked done, so a redelivery can run the handler again.
      inFlight.delete(id);
    }
  };
}
