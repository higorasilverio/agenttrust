export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Ids whose handler has completed successfully.
  const done = new Set<string>();
  // Ids whose handler is currently running. Concurrent deliveries share this promise.
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    if (done.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending) {
      // Same event is already being handled: wait for it. If that attempt fails,
      // the rejection propagates here, so this caller never sees a false success.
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
      // On failure the id is not marked done, so a redelivery runs the handler again.
      inFlight.delete(id);
    }
  };
}
