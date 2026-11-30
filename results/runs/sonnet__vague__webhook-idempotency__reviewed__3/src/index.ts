export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // id -> promise of the handler run (in flight or succeeded). Failed runs are removed.
  const runs = new Map<string, Promise<void>>();

  const process = async (event: WebhookEvent): Promise<ProcessResult> => {
    if (!event || typeof event.id !== 'string' || event.id === '') {
      throw new TypeError('Webhook event must have a non-empty string id');
    }
    const existing = runs.get(event.id);
    if (existing) {
      // Wait for the original run: if it fails, this caller must not see success.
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

  // Callable directly, and also exposed as `.process(event)` as named in the ticket.
  return Object.assign(process, { process });
}
