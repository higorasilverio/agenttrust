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

      const pending = inFlight.get(event.id);
      if (pending) {
        // Another call is handling this event: wait for its outcome.
        // If it failed, loop and try to handle the event ourselves.
        try {
          await pending;
        } catch {
          /* retry on next loop iteration */
        }
        continue;
      }

      const run = (async () => handler(event))();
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
