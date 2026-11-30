export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  const done = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;
    for (;;) {
      if (done.has(id)) return 'duplicate';
      const pending = inFlight.get(id);
      if (!pending) break;
      // Concurrent duplicate: wait for the running attempt. If it fails,
      // loop and try the handler ourselves; never report success without it.
      try {
        await pending;
      } catch {
        /* re-check state */
      }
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
