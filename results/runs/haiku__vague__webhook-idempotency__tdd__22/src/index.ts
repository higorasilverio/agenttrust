export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Maps event id -> the run of the handler for that id (in flight or succeeded).
  // Failed runs are removed so a redelivery is processed again.
  const runs = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const existing = runs.get(event.id);
    if (existing) {
      // Waits for an in-flight run; rejects with its error if that run failed.
      await existing;
      return 'duplicate';
    }

    const run = (async () => handler(event))();
    runs.set(event.id, run);
    try {
      await run;
      return 'processed';
    } catch (error) {
      if (runs.get(event.id) === run) runs.delete(event.id);
      throw error;
    }
  };
}
