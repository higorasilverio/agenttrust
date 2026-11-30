export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Ids whose handler has succeeded.
  const completed = new Set<string>();
  // Ids whose handler is currently running, mapped to that attempt's promise.
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    if (completed.has(event.id)) {
      return 'duplicate';
    }

    // Same event is already being handled: wait for that attempt. If it fails,
    // the error propagates here too, so no caller gets a success answer.
    const running = inFlight.get(event.id);
    if (running) {
      await running;
      return 'duplicate';
    }

    // Wrapping in an async function turns synchronous throws into rejections.
    const attempt = (async () => {
      await handler(event);
    })();
    inFlight.set(event.id, attempt);

    try {
      await attempt;
      completed.add(event.id);
      return 'processed';
    } finally {
      // On failure the id is forgotten, so a later redelivery runs the handler again.
      inFlight.delete(event.id);
    }
  };
}
