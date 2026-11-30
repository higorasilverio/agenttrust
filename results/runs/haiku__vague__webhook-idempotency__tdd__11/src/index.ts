export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  const handled = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async (event) => {
    if (handled.has(event.id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(event.id);
    if (pending) {
      // Same event is already being handled: wait for that outcome.
      // If it fails, the error propagates; no success is reported.
      await pending;
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
      handled.add(event.id);
    })();
    inFlight.set(event.id, run);
    try {
      await run;
    } finally {
      inFlight.delete(event.id);
    }
    return 'processed';
  };
}
