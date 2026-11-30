export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Tracks runs by event id: in-flight or succeeded. A failed run is removed
  // so the provider's redelivery can run the handler again.
  const runs = new Map<string, Promise<void>>();

  return async (event) => {
    const id = event.id;
    const existing = runs.get(id);
    if (existing !== undefined) {
      // Waits for an in-flight run; rejects with its error if it failed.
      await existing;
      return 'duplicate';
    }

    // Promise.resolve().then defers the handler call so `run` is stored in the
    // map before a synchronous throw can clear it.
    const run: Promise<void> = Promise.resolve()
      .then(() => handler(event))
      .catch((err: unknown) => {
        if (runs.get(id) === run) runs.delete(id);
        throw err;
      });
    runs.set(id, run);

    await run;
    return 'processed';
  };
}
