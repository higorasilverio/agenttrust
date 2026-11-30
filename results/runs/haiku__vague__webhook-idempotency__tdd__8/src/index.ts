export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  const handled = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async (event) => {
    if (handled.has(event.id)) return 'duplicate';

    // A concurrent delivery waits for the running attempt. If that attempt
    // failed, this rejects too, so no caller sees success for a failed handler.
    const pending = inFlight.get(event.id);
    if (pending) {
      await pending;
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
}
