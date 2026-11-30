export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  const done = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async (event) => {
    const id = event.id;
    if (done.has(id)) return 'duplicate';

    const pending = inFlight.get(id);
    if (pending) {
      // Wait for the running attempt; if it fails, this caller gets the error too,
      // so we never report 'duplicate' for an event that has not succeeded.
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
    } finally {
      inFlight.delete(id);
    }
    return 'processed';
  };
}
