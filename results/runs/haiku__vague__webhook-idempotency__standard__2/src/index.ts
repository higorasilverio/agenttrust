export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Maps event id -> the run of the handler for that id.
  // A pending entry means the handler is in flight; a resolved entry means it succeeded.
  // Failed runs are removed so the provider's redelivery runs the handler again.
  const runs = new Map<string, Promise<void>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    const existing = runs.get(event.id);
    if (existing) {
      // Wait for the earlier run. If it failed, this rejects with the same error,
      // so the caller never receives a success for an unsuccessful handler.
      await existing;
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
    runs.set(event.id, run);

    try {
      await run;
    } catch (err) {
      if (runs.get(event.id) === run) {
        runs.delete(event.id);
      }
      throw err;
    }
    return 'processed';
  };
}
