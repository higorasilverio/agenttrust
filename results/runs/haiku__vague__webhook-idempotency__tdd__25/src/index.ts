export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  const handled = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();
  return async (event) => {
    if (handled.has(event.id)) {
      return 'duplicate';
    }
    const pending = inFlight.get(event.id);
    if (pending) {
      // Same event already being handled: wait for its outcome.
      // Success -> duplicate; failure -> the same error propagates.
      await pending;
      return 'duplicate';
    }
    const attempt = Promise.resolve().then(() => handler(event));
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
