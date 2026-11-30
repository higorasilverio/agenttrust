export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Event ids whose handler has completed successfully.
  const done = new Set<string>();
  // Event ids whose handler is currently running, keyed to its outcome.
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    if (done.has(id)) {
      return 'duplicate';
    }

    // A concurrent delivery of the same event: wait for the running attempt.
    // If it fails, this caller fails too, so no success is reported for it.
    const pending = inFlight.get(id);
    if (pending !== undefined) {
      await pending;
      return 'duplicate';
    }

    const attempt = (async () => {
      await handler(event);
    })();
    inFlight.set(id, attempt);

    try {
      await attempt;
      done.add(id);
      return 'processed';
    } finally {
      // On failure the id is not marked done, so a redelivery runs the handler again.
      inFlight.delete(id);
    }
  };
}
