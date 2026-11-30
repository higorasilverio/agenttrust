export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  const handled = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    if (handled.has(event.id)) return 'duplicate';

    const pending = inFlight.get(event.id);
    if (pending) {
      await pending;
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
      handled.add(event.id);
    })();
    inFlight.set(event.id, run);
    try {
      await run;
      return 'processed';
    } finally {
      inFlight.delete(event.id);
    }
  };
}
