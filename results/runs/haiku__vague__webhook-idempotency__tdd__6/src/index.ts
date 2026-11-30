export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Runs (in progress or successfully completed) per event id.
  const runs = new Map<string, Promise<void>>();

  return async (event) => {
    const existing = runs.get(event.id);
    if (existing) {
      await existing; // rejects with the handler's error if that run failed
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
    runs.set(event.id, run);

    try {
      await run;
    } catch (error) {
      // Forget failed runs so a redelivery can process the event again.
      runs.delete(event.id);
      throw error;
    }
    return 'processed';
  };
}
