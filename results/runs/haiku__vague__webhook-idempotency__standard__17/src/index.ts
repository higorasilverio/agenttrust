export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Event id -> the run for that event (in flight or succeeded).
  // Failed runs are removed so that a redelivered event is processed again.
  const runs = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const existing = runs.get(event.id);
    if (existing) {
      // Wait for the earlier run: success means it's a duplicate,
      // failure propagates the handler's error to this caller too.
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
