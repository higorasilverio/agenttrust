export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Per-processor state. Entries exist only while an attempt is in flight
  // or after it has succeeded; failed attempts are removed (rule 4).
  const attempts = new Map<string, Promise<void>>();
  const done = new Set<string>();

  return function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    if (done.has(id)) {
      return Promise.resolve('duplicate');
    }

    const inFlight = attempts.get(id);
    if (inFlight) {
      // Wait for the attempt in progress: success -> duplicate, failure -> same error.
      return inFlight.then(() => 'duplicate' as const);
    }

    // An async arrow converts a synchronous throw from the handler into a rejection.
    const attempt = (async () => handler(event))();
    attempts.set(id, attempt);

    return attempt.then(
      () => {
        attempts.delete(id);
        done.add(id);
        return 'processed' as const;
      },
      (error: unknown) => {
        attempts.delete(id);
        throw error;
      },
    );
  };
}
