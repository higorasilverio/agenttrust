export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Ids whose handler has succeeded. Only these are answered with 'duplicate'.
  const done = new Set<string>();
  // Ids whose handler is currently running. A concurrent copy waits on this
  // instead of starting the handler a second time.
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    if (done.has(event.id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(event.id);
    if (pending !== undefined) {
      // Throws the in-flight handler's error if it fails, so no false success.
      await pending;
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
      // Mark done before any waiter resumes, so later copies see it.
      done.add(event.id);
    })();
    inFlight.set(event.id, run);

    try {
      await run;
      return 'processed';
    } finally {
      // On failure the id is not marked done, so a redelivery runs the handler again.
      inFlight.delete(event.id);
    }
  };
}
