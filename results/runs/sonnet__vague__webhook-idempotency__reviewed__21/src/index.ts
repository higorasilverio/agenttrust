export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = ((event: WebhookEvent) => Promise<ProcessResult>) & {
  process: (event: WebhookEvent) => Promise<ProcessResult>;
};

export function createProcessor(handler: Handler): Processor {
  const done = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  const process = async (event: WebhookEvent): Promise<ProcessResult> => {
    if (done.has(event.id)) return 'duplicate';

    const pending = inFlight.get(event.id);
    if (pending) {
      // Wait for the first attempt; if it fails, this caller gets the error too.
      await pending;
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
    inFlight.set(event.id, run);
    try {
      await run;
      done.add(event.id);
      return 'processed';
    } finally {
      inFlight.delete(event.id);
    }
  };

  // Callable directly, and also exposed as `.process(event)`.
  return Object.assign((event: WebhookEvent) => process(event), { process });
}
