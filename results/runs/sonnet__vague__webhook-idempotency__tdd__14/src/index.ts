export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // id -> promise of the handler run; kept after success, removed on failure.
  const runs = new Map<string, Promise<void>>();
  return async (event) => {
    const existing = runs.get(event.id);
    if (existing) {
      await existing; // rejects with the handler's error if it fails
      return 'duplicate';
    }
    const run = (async () => handler(event))();
    runs.set(event.id, run);
    try {
      await run;
    } catch (e) {
      runs.delete(event.id);
      throw e;
    }
    return 'processed';
  };
}
