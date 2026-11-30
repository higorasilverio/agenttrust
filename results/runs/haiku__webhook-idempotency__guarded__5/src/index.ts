export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Per-processor state (rule 7).
  // Ids whose handler run succeeded.
  const processed = new Set<string>();
  // Ids currently being handled, mapped to the promise of that attempt.
  const inFlight = new Map<string, Promise<ProcessResult>>();

  return function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    // Rule 2: already processed successfully.
    if (processed.has(id)) {
      return Promise.resolve('duplicate');
    }

    // Rule 3: an attempt for this id is in progress; wait for it.
    // On success it resolves 'processed' here, which we report as 'duplicate'.
    // On failure the same error propagates (rule 3, failure branch).
    const pending = inFlight.get(id);
    if (pending !== undefined) {
      return pending.then((): ProcessResult => 'duplicate');
    }

    // Rule 1: first sight of this id. Start an attempt.
    // Wrapping in Promise.resolve().then(...) turns a synchronous throw from
    // the handler into a rejection (rule 5) and keeps the inFlight entry
    // registered before the handler runs.
    const attempt = Promise.resolve().then(() => handler(event));

    const run: Promise<ProcessResult> = attempt.then(
      () => {
        // Rule 1: success. Mark processed (rule 2 for later calls).
        processed.add(id);
        inFlight.delete(id);
        return 'processed';
      },
      (error: unknown) => {
        // Rule 4: failure. Not marked processed, so a later call retries.
        inFlight.delete(id);
        throw error;
      },
    );

    inFlight.set(id, run);
    return run;
  };
}
