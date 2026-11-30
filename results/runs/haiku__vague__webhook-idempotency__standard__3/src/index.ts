export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Event ids whose handler has completed successfully.
  const done = new Set<string>();
  // Event ids whose handler is currently running, shared by concurrent callers.
  const inFlight = new Map<string, Promise<void>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    if (done.has(event.id)) {
      return 'duplicate';
    }

    const running = inFlight.get(event.id);
    if (running) {
      // Another caller is handling this event right now. If it succeeds we
      // report a duplicate; if it fails, its error propagates to us as well.
      await running;
      return 'duplicate';
    }

    // Wrapping in an async function turns a synchronous throw into a rejection.
    const attempt = (async () => {
      await handler(event);
    })();
    inFlight.set(event.id, attempt);

    try {
      await attempt;
      done.add(event.id);
      return 'processed';
    } finally {
      // On failure the id is not marked done, so a redelivery runs the handler again.
      inFlight.delete(event.id);
    }
  };
}
