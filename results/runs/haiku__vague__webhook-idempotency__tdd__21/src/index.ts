export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  const seen = new Map<string, Promise<void>>();

  return async (event) => {
    const existing = seen.get(event.id);
    if (existing) {
      await existing;
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
    seen.set(event.id, run);

    try {
      await run;
    } catch (err) {
      seen.delete(event.id);
      throw err;
    }
    return 'processed';
  };
}
