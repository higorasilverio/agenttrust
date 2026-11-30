export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Ids whose handler has completed successfully.
  const handled = new Set<string>();
  // Ids whose handler is currently running, keyed to the shared attempt.
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    if (handled.has(event.id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(event.id);
    if (pending !== undefined) {
      // A concurrent attempt for the same id is running. Wait for it:
      // if it succeeds this is a duplicate; if it fails, the error propagates
      // to this caller too, so no success is reported for a failed handler.
      await pending;
      return 'duplicate';
    }

    const attempt = (async () => {
      await handler(event);
    })();
    inFlight.set(event.id, attempt);

    try {
      await attempt;
      handled.add(event.id);
      return 'processed';
    } finally {
      // Always clear the in-flight marker so a failed event can be retried.
      inFlight.delete(event.id);
    }
  };
}
