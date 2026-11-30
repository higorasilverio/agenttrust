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
      // Concurrent duplicate: only report 'duplicate' if the first attempt succeeded;
      // otherwise the first attempt's error propagates to this caller too.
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
      inFlight.delete(id);
    }
  };
}
