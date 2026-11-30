export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  const handled = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    if (handled.has(event.id)) {
      return 'duplicate';
    }

    const running = inFlight.get(event.id);
    if (running) {
      await running;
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
