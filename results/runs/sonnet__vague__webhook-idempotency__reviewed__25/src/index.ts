export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // id -> promise of the handler run (in flight or succeeded). Failed runs are removed.
  const runs = new Map<string, Promise<void>>();

  const process: Processor = async (event) => {
    const existing = runs.get(event.id);
    if (existing) {
      // Wait for the in-flight/finished run; if it failed, this caller gets the error too.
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

  // Callable as processor(event) and, as the spec names it, processor.process(event).
  return Object.assign(process, { process });
}
