export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  const done = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async (event) => {
    if (done.has(event.id)) return 'duplicate';

    const pending = inFlight.get(event.id);
    if (pending) {
      // Concurrent duplicate: succeed only if the original handler succeeds;
      // otherwise this rejects with the handler's error.
      await pending;
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
    inFlight.set(event.id, run);
    try {
      await run;
      done.add(event.id);
      return 'processed';
    } finally {
      // On failure the id is not recorded, so a redelivery is processed again.
      inFlight.delete(event.id);
    }
  };
}
