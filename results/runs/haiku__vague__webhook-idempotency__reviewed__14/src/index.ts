export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Event ids whose handler has completed successfully.
  const done = new Set<string>();
  // Event ids whose handler is currently running (shared by concurrent deliveries).
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    while (true) {
      if (done.has(id)) return 'duplicate';

      const pending = inFlight.get(id);
      if (!pending) break;

      try {
        // Another delivery is running this event; wait for it.
        await pending;
        return 'duplicate';
      } catch {
        // That attempt failed, so the event is not handled. Loop and try again
        // (or pick up the completed state if another caller already succeeded).
      }
    }

    // Wrap in an async function so a synchronous throw becomes a rejection.
    const run = (async () => {
      await handler(event);
    })();
    inFlight.set(id, run);

    try {
      await run;
      done.add(id);
      return 'processed';
    } finally {
      inFlight.delete(id);
    }
  };
}
