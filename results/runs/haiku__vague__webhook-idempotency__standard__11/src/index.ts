export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Ids whose handler has completed successfully.
  const handled = new Set<string>();
  // Ids whose handler is currently running. Concurrent deliveries of the same
  // event wait on this promise instead of invoking the handler again.
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    if (handled.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending) {
      // Another delivery is already running this event. If it succeeds we
      // report a duplicate; if it fails, awaiting rethrows its error, so we
      // never report success for a failed handler.
      await pending;
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
    inFlight.set(id, run);

    try {
      await run;
      handled.add(id);
      return 'processed';
    } finally {
      // On failure the id is not marked handled, so a redelivery runs again.
      inFlight.delete(id);
    }
  };
}
