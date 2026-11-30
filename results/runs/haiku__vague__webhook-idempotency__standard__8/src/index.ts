export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Tracks every event id that has been claimed. The promise is kept so that a
  // concurrent delivery of the same event waits for the first run instead of
  // running the handler again. If the handler fails, the entry is removed so the
  // provider's redelivery can run the handler again.
  const claimed = new Map<string, Promise<void>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    const existing = claimed.get(event.id);
    if (existing !== undefined) {
      // Re-throws if the first run failed; never reports success for a failed event.
      await existing;
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
    claimed.set(event.id, run);

    try {
      await run;
      return 'processed';
    } catch (err) {
      claimed.delete(event.id);
      throw err;
    }
  };
}
