export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  const done = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event) {
    for (;;) {
      if (done.has(event.id)) return 'duplicate';
      const running = inFlight.get(event.id);
      if (running) {
        // Wait for the in-flight attempt; only report duplicate if it succeeded.
        try {
          await running;
        } catch {
          // First attempt failed: loop and try again ourselves.
        }
        continue;
      }
      const attempt = (async () => {
        await handler(event);
      })();
      inFlight.set(event.id, attempt);
      try {
        await attempt;
        done.add(event.id);
        return 'processed';
      } finally {
        inFlight.delete(event.id);
      }
    }
  };
}
