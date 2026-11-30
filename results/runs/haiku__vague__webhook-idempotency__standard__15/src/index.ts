export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Ids whose handler has completed successfully.
  const completed = new Set<string>();
  // Ids whose handler is currently running, shared by concurrent callers.
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    if (completed.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending) {
      // Another call is already running this event. Wait for its outcome:
      // success means it was handled (duplicate for us); failure propagates.
      await pending;
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
    inFlight.set(id, run);

    try {
      await run;
      completed.add(id);
      return 'processed';
    } finally {
      // On failure, forget the id so the provider's redelivery can be processed.
      inFlight.delete(id);
    }
  };
}
