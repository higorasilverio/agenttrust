export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // id -> in-flight or successfully completed handler run
  const runs = new Map<string, Promise<void>>();

  return async (event) => {
    const existing = runs.get(event.id);
    if (existing) {
      // Wait for the original run: only report 'duplicate' if it succeeded.
      await existing;
      return 'duplicate';
    }
    const run = (async () => handler(event))();
    runs.set(event.id, run);
    try {
      await run;
    } catch (err) {
      // Allow the provider's retry to be processed.
      if (runs.get(event.id) === run) runs.delete(event.id);
      throw err;
    }
    return 'processed';
  };
}
