export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  const done = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;
    if (done.has(id)) return 'duplicate';

    const pending = inFlight.get(id);
    if (pending) {
      await pending; // rejects with the same error if the attempt fails
      return 'duplicate';
    }

    const attempt = (async () => {
      await handler(event); // sync throws become rejections here
    })();
    inFlight.set(id, attempt);
    try {
      await attempt;
      done.add(id);
    } finally {
      inFlight.delete(id);
    }
    return 'processed';
  };
}
