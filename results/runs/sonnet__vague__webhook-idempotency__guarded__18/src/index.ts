export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // id -> promise of the handler run (in flight or succeeded). Failed runs are removed.
  const seen = new Map<string, Promise<void>>();

  return async (event) => {
    const existing = seen.get(event.id);
    if (existing) {
      // Wait for the first run: a duplicate is only reported if it succeeded;
      // if it failed, this caller gets the same error.
      await existing;
      return 'duplicate';
    }
    const run = (async () => handler(event))();
    seen.set(event.id, run);
    try {
      await run;
    } catch (err) {
      if (seen.get(event.id) === run) seen.delete(event.id);
      throw err;
    }
    return 'processed';
  };
}
