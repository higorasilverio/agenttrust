export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  const done = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return (event) => {
    const id = event.id;
    if (done.has(id)) return Promise.resolve('duplicate');

    const existing = inFlight.get(id);
    if (existing) return existing.then(() => 'duplicate' as const);

    const attempt = (async () => {
      await handler(event);
    })();
    inFlight.set(id, attempt);
    return attempt.then(
      () => {
        done.add(id);
        inFlight.delete(id);
        return 'processed' as const;
      },
      (err) => {
        inFlight.delete(id);
        throw err;
      },
    );
  };
}
