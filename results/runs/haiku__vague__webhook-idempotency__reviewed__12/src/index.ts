export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Event ids whose handler completed successfully.
  const done = new Set<string>();
  // Event ids currently being handled, so concurrent duplicates wait for the outcome.
  const inflight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    for (;;) {
      if (done.has(id)) return 'duplicate';

      const running = inflight.get(id);
      if (!running) break;

      try {
        await running;
      } catch {
        // The in-flight attempt failed, so the event is not handled. Try again ourselves.
        continue;
      }
      return 'duplicate';
    }

    const attempt = (async () => {
      await handler(event);
    })();
    inflight.set(id, attempt);

    try {
      await attempt;
      done.add(id);
      return 'processed';
    } finally {
      inflight.delete(id);
    }
  };
}
