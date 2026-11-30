export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  const done = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async (event) => {
    for (;;) {
      if (done.has(event.id)) return 'duplicate';
      const pending = inFlight.get(event.id);
      if (pending) {
        // Wait for the running attempt; only report duplicate if it succeeded.
        try {
          await pending;
        } catch {
          // First attempt failed: loop and try again ourselves.
        }
        continue;
      }
      const run = (async () => {
        await handler(event); // sync throws become rejections
      })();
      inFlight.set(event.id, run);
      try {
        await run;
        done.add(event.id);
        return 'processed';
      } finally {
        inFlight.delete(event.id);
      }
    }
  };
}
