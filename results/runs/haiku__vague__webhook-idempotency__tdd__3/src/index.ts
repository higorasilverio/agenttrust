export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Attempts keyed by event id. An entry exists while the handler is running
  // and after it has succeeded; a failed attempt is removed so redelivery can retry.
  const attempts = new Map<string, Promise<void>>();

  return async (event) => {
    const existing = attempts.get(event.id);
    if (existing) {
      // Rejects if the in-flight attempt fails, so a duplicate never reports success for a failed handler.
      await existing;
      return 'duplicate';
    }

    const attempt = (async () => {
      await handler(event);
    })();
    attempts.set(event.id, attempt);

    try {
      await attempt;
      return 'processed';
    } catch (error) {
      attempts.delete(event.id);
      throw error;
    }
  };
}
