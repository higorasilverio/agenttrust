export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Ids whose handler completed successfully.
  const handled = new Set<string>();
  // Handler runs currently in progress, so concurrent deliveries wait on them
  // instead of running the handler a second time.
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    if (handled.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending) {
      // Propagates the error if the in-flight attempt fails, so no caller
      // receives success for an event whose handler did not succeed.
      await pending;
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
    inFlight.set(id, run);

    try {
      await run;
      handled.add(id);
      return 'processed';
    } finally {
      // On failure this lets a redelivery run the handler again.
      inFlight.delete(id);
    }
  };
}
