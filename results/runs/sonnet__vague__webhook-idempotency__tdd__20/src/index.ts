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
        // Wait for the in-flight attempt; if it failed, loop and take over.
        await pending.catch(() => undefined);
        continue;
      }

      const attempt = (async () => handler(event))();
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
