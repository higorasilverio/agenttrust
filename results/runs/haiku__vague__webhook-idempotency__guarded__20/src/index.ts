export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Events whose handler is currently running, or has succeeded.
  // A failed event is removed so that the provider's re-send runs the handler again.
  const inFlight = new Map<string, Promise<void>>();
  const done = new Set<string>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    if (done.has(event.id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(event.id);
    if (pending) {
      // Another copy is still running. Wait for its outcome: success means duplicate,
      // failure means this caller must not be told the event was handled.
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
      inFlight.delete(event.id);
    }
  };
}
