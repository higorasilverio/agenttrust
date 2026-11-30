export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Runs for each event id that has been seen and not failed. A failed run is
  // removed so the provider's redelivery can be processed again.
  const runs = new Map<string, Promise<void>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    const existing = runs.get(event.id);
    if (existing) {
      await existing;
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
    runs.set(event.id, run);
    // Registered before the await below, so the entry is removed before any
    // caller sees the failure.
    run.catch(() => {
      runs.delete(event.id);
    });

    await run;
    return 'processed';
  };
}
