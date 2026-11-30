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

    const pending = inFlight.get(id);
    if (pending) return pending.then((): ProcessResult => 'duplicate');

    const attempt = new Promise<void>((resolve, reject) => {
      try {
        Promise.resolve(handler(event)).then(resolve, reject);
      } catch (err) {
        reject(err);
      }
    });
    inFlight.set(id, attempt);
    return attempt.then(
      (): ProcessResult => {
        done.add(id);
        inFlight.delete(id);
        return 'processed';
      },
      (err) => {
        inFlight.delete(id);
        throw err;
      },
    );
  };
}
