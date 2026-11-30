export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Maps event id -> the promise of the handler run for that id.
  // Entries stay while the handler is in flight or has succeeded.
  // Entries for failed runs are removed so the provider's redelivery runs the handler again.
  const runs = new Map<string, Promise<void>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    const existing = runs.get(event.id);
    if (existing) {
      // Already handled, or currently being handled. Wait for that run:
      // if it failed, the caller gets the same error and must not be told "success".
      await existing;
      return 'duplicate';
    }

    // Defer the handler call to a microtask so the entry is registered before it runs.
    const run = Promise.resolve().then(() => handler(event));
    runs.set(event.id, run);

    try {
      await run;
      return 'processed';
    } catch (err) {
      if (runs.get(event.id) === run) {
        runs.delete(event.id);
      }
      throw err;
    }
  };
}
