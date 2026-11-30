export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Event ids whose handler has completed successfully.
  const completed = new Set<string>();
  // Event ids whose handler is currently running; concurrent duplicates wait on it.
  const inFlight = new Map<string, Promise<void>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    const id = event.id;

    if (completed.has(id)) {
      return 'duplicate';
    }

    const running = inFlight.get(id);
    if (running) {
      // Share the outcome of the first run: success -> 'duplicate', failure -> same error.
      await running;
      return 'duplicate';
    }

    // Wrapping in an async function turns synchronous throws into rejections.
    const run = (async () => {
      await handler(event);
    })();
    inFlight.set(id, run);

    try {
      await run;
    } finally {
      inFlight.delete(id);
    }
    // Only reached when the handler succeeded; failures propagate and are not recorded,
    // so the provider's redelivery will run the handler again.
    completed.add(id);
    return 'processed';
  };
}
