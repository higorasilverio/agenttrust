export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Runs per event id: in-flight or successfully completed runs.
  // Failed runs are removed so a provider redelivery can run them again.
  const runs = new Map<string, Promise<void>>();

  return async (event) => {
    const existing = runs.get(event.id);
    if (existing) {
      await existing; // rejects with the same error if the in-flight run fails
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
    runs.set(event.id, run);

    try {
      await run;
    } catch (error) {
      runs.delete(event.id);
      throw error;
    }
    return 'processed';
  };
}
