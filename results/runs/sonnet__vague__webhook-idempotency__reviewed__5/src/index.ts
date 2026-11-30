export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(
  handler: Handler,
): Processor & { process: Processor } {
  const done = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  const process: Processor = async (event) => {
    if (done.has(event.id)) return 'duplicate';

    const pending = inFlight.get(event.id);
    if (pending) {
      // Concurrent duplicate: only report success if the original succeeded.
      await pending;
      return 'duplicate';
    }

    const run = (async () => handler(event))();
    inFlight.set(event.id, run);
    try {
      await run;
      done.add(event.id);
      return 'processed';
    } finally {
      inFlight.delete(event.id);
    }
  };

  // Callable directly, and also exposed as `process(event)` per the spec.
  return Object.assign((event: WebhookEvent) => process(event), { process });
}
