export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Maps event id -> the attempt that is running or has succeeded.
  // A failed attempt is removed so that a redelivery runs the handler again.
  const attempts = new Map<string, Promise<void>>();

  return async (event: WebhookEvent): Promise<ProcessResult> => {
    const existing = attempts.get(event.id);
    if (existing !== undefined) {
      // Waits for an in-flight attempt; rethrows its error if it failed,
      // so a caller never gets success for an event whose handler failed.
      await existing;
      return 'duplicate';
    }

    // Registered synchronously, before any await, so concurrent deliveries see it.
    const attempt: Promise<void> = Promise.resolve()
      .then(() => handler(event))
      .catch((err: unknown) => {
        if (attempts.get(event.id) === attempt) {
          attempts.delete(event.id);
        }
        throw err;
      });
    attempts.set(event.id, attempt);

    await attempt;
    return 'processed';
  };
}
