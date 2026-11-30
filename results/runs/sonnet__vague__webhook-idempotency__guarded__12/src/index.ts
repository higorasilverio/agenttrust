export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // id -> promise of the handler run (in flight or succeeded). Failed runs are removed.
  const runs = new Map<string, Promise<void>>();

  return async (event) => {
    const existing = runs.get(event.id);
    if (existing) {
      // Wait for the original run: a duplicate is only reported if it succeeded;
      // if it failed, the handler's error is propagated to this caller too.
      await existing;
      return 'duplicate';
    }
    const run = (async () => handler(event))();
    runs.set(event.id, run);
    try {
      await run;
    } catch (err) {
      if (runs.get(event.id) === run) runs.delete(event.id);
      throw err;
    }
    return 'processed';
  };
}
