export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Event ids whose handler has completed successfully.
  const completed = new Set<string>();
  // Event ids whose handler is currently running, keyed to its outcome.
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    if (completed.has(event.id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(event.id);
    if (pending) {
      // Another delivery of this event is running. Wait for its outcome:
      // success means it was handled (duplicate); failure is propagated so
      // this caller never reports success for an unhandled event.
      await pending;
      return 'duplicate';
    }

    // Start the handler on a later microtask, after the in-flight entry is
    // registered. Otherwise a re-submission made synchronously from inside the
    // handler would not see the entry and would run the handler a second time.
    const run = Promise.resolve().then(() => handler(event));
    inFlight.set(event.id, run);

    try {
      await run;
      completed.add(event.id);
      return 'processed';
    } finally {
      // On failure the id is not marked completed, so a redelivery retries.
      inFlight.delete(event.id);
    }
  };
}
