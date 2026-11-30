export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Event ids whose handler has completed successfully.
  const handled = new Set<string>();
  // Event ids whose handler is currently running.
  const inFlight = new Map<string, Promise<void>>();

  const run = async (event: WebhookEvent): Promise<ProcessResult> => {
    if (handled.has(event.id)) return 'duplicate';

    const existing = inFlight.get(event.id);
    if (existing) {
      // Another call is handling this event right now: wait for its outcome.
      try {
        await existing;
      } catch {
        // The other attempt failed, so the event is not handled yet.
        // Fall through and try it ourselves.
        return run(event);
      }
      return 'duplicate';
    }

    const attempt = (async () => {
      await handler(event);
    })();
    inFlight.set(event.id, attempt);
    try {
      await attempt;
      handled.add(event.id);
      return 'processed';
    } finally {
      inFlight.delete(event.id);
    }
  };

  return (event: WebhookEvent) => run(event);
}
