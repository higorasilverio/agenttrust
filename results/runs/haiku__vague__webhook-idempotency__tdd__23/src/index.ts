export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  const handled = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    for (;;) {
      if (handled.has(id)) return 'duplicate';
      const pending = inFlight.get(id);
      if (!pending) break;
      try {
        await pending;
      } catch {
        // The in-flight attempt failed; loop and try to run it ourselves.
      }
    }

    const run = Promise.resolve()
      .then(() => handler(event))
      .then(() => {
        handled.add(id);
      })
      .finally(() => {
        inFlight.delete(id);
      });
    inFlight.set(id, run);

    await run;
    return 'processed';
  };
}
