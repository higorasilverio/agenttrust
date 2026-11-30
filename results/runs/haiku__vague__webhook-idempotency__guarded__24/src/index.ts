export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // One entry per event id: the attempt that is running or has succeeded.
  // Failed attempts are removed so a redelivery of the event runs the handler again.
  const attempts = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const existing = attempts.get(event.id);
    if (existing) {
      // Wait for the earlier attempt. If it failed, this rejects with the same error,
      // so a caller never gets a success answer for an event whose handler did not succeed.
      await existing;
      return 'duplicate';
    }

    const attempt = (async () => {
      await handler(event);
    })();
    attempts.set(event.id, attempt);

    try {
      await attempt;
    } catch (error) {
      if (attempts.get(event.id) === attempt) {
        attempts.delete(event.id);
      }
      throw error;
    }
    return 'processed';
  };
}
