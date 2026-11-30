export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Maps event id -> promise of the handler run (in flight or succeeded).
  // Failed runs are removed so a redelivery runs the handler again.
  const runs = new Map<string, Promise<void>>();

  return async (event) => {
    const existing = runs.get(event.id);
    if (existing) {
      await existing; // rejects if the in-flight run fails
      return 'duplicate';
    }

    const run = Promise.resolve().then(() => handler(event));
    runs.set(event.id, run);
    try {
      await run;
      return 'processed';
    } catch (error) {
      runs.delete(event.id);
      throw error;
    }
  };
}
