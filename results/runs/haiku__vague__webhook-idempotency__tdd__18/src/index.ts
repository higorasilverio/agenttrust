export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  const handled = new Set<string>();
  // Latest pending attempt per event id. Attempts for the same id run one after another.
  const pending = new Map<string, Promise<ProcessResult>>();

  return async (event) => {
    const previous = pending.get(event.id) ?? Promise.resolve();
    const current: Promise<ProcessResult> = previous
      .catch(() => undefined)
      .then(async () => {
        if (handled.has(event.id)) return 'duplicate';
        await handler(event);
        handled.add(event.id);
        return 'processed';
      });

    pending.set(event.id, current);
    try {
      return await current;
    } finally {
      if (pending.get(event.id) === current) pending.delete(event.id);
    }
  };
}
