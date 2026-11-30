export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Event ids that were processed successfully.
  const done = new Set<string>();
  // Attempts currently running, keyed by event id. Each promise settles
  // with the handler's outcome (resolve on success, reject with its error).
  const inflight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    // Rule 2: already processed successfully.
    if (done.has(id)) return 'duplicate';

    // Rule 3: an attempt is in progress; wait for it.
    const running = inflight.get(id);
    if (running !== undefined) {
      await running; // rejects with the same error if that attempt fails
      return 'duplicate';
    }

    // Rule 1 / 4 / 5: start a new attempt. Deferring the handler call to a
    // microtask guarantees the inflight entry exists before the handler runs,
    // and any synchronous throw becomes a rejection.
    const attempt = Promise.resolve().then(() => handler(event)).then(() => undefined);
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
