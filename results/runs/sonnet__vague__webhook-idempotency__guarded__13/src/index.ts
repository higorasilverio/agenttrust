export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // id -> in-flight or successfully completed handler run
  const seen = new Map<string, Promise<void>>();

  return async (event) => {
    const existing = seen.get(event.id);
    if (existing) {
      // Resolves only if the original run succeeded; otherwise rethrows its error.
      await existing;
      return 'duplicate';
    }
    const run = (async () => handler(event))();
    seen.set(event.id, run);
    try {
      await run;
    } catch (err) {
      seen.delete(event.id); // allow the provider's retry
      throw err;
    }
    return 'processed';
  };
}
