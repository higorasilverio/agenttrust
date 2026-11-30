export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  const done = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async (event) => {
    if (done.has(event.id)) return 'duplicate';

    const running = inFlight.get(event.id);
    if (running) {
      // Concurrent duplicate: only report success if the first run succeeded.
      await running;
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
    inFlight.set(event.id, run);
    try {
      await run;
      done.add(event.id);
    } finally {
      inFlight.delete(event.id);
    }
    return 'processed';
  };
}
