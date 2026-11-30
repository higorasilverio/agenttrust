export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  const processed = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    if (processed.has(event.id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(event.id);
    if (pending) {
      await pending;
      return 'duplicate';
    }

    // The async IIFE turns a synchronous throw from the handler into a rejection.
    const attempt = (async () => {
      await handler(event);
    })();
    inFlight.set(event.id, attempt);

    try {
      await attempt;
      processed.add(event.id);
      return 'processed';
    } finally {
      inFlight.delete(event.id);
    }
  };
}
