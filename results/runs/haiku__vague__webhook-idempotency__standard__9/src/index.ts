export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Event ids whose handler has completed successfully.
  const done = new Set<string>();
  // Event ids whose handler is currently running, shared by concurrent callers.
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    if (done.has(id)) {
      return 'duplicate';
    }

    const running = inFlight.get(id);
    if (running) {
      // Wait for the outcome of the first attempt. If it failed, this rejects
      // and the caller gets the error, never a success answer.
      await running;
      return 'duplicate';
    }

    const attempt = (async () => {
      await handler(event);
    })();
    inFlight.set(id, attempt);

    try {
      await attempt;
      done.add(id);
      return 'processed';
    } finally {
      // Clear the in-flight marker on both success and failure so that a
      // failed event can be retried when the provider re-sends it.
      inFlight.delete(id);
    }
  };
}
