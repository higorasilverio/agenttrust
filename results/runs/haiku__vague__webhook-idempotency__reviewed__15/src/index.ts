export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Event ids whose handler has succeeded. These are never run again.
  const done = new Set<string>();
  // Event ids whose handler is currently running. Concurrent deliveries
  // wait on this promise instead of running the handler a second time.
  const inFlight = new Map<string, Promise<void>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    const id = event.id;

    if (done.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending !== undefined) {
      // Another delivery is handling this event. Wait for its outcome:
      // success means it is already handled; failure propagates the error.
      await pending;
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
    inFlight.set(id, run);

    try {
      await run;
      done.add(id);
      return 'processed';
    } finally {
      // Whether it succeeded or failed, the in-flight entry is cleared.
      // On failure the id is not in `done`, so a redelivery runs the handler again.
      inFlight.delete(id);
    }
  };
}
