export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  const processed = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async (event) => {
    if (processed.has(event.id)) return 'duplicate';

    const pending = inFlight.get(event.id);
    if (pending) {
      // Wait for the running handler; only a success counts as a duplicate.
      try {
        await pending;
        return 'duplicate';
      } catch {
        return processOnce(event);
      }
    }

    return processOnce(event);
  };

  async function processOnce(event: WebhookEvent): Promise<ProcessResult> {
    const run = (async () => handler(event))();
    inFlight.set(event.id, run);
    try {
      await run;
      processed.add(event.id);
      return 'processed';
    } finally {
      inFlight.delete(event.id);
    }
  }
}
