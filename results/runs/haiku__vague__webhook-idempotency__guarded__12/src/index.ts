export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Event ids whose handler has finished successfully.
  const completed = new Set<string>();
  // Event ids whose handler is currently running.
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    if (completed.has(event.id)) {
      return 'duplicate';
    }

    const running = inFlight.get(event.id);
    if (running) {
      // Same event arrived while the handler is still running: wait for it.
      // If that run fails, the error propagates here too (no success answer).
      await running;
      return 'duplicate';
    }

    // Wrapping in an async function turns synchronous throws into rejections.
    const run = (async () => {
      await handler(event);
    })();
    inFlight.set(event.id, run);

    try {
      await run;
      completed.add(event.id);
      return 'processed';
    } finally {
      // On failure the id is not completed, so a redelivery runs the handler again.
      inFlight.delete(event.id);
    }
  };
}
