export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Per-processor state (rule 7).
  const completed = new Set<string>();
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    // Rule 2: already processed successfully.
    if (completed.has(id)) {
      return 'duplicate';
    }

    // Rule 3: an attempt for this id is in progress; wait for it.
    // If it succeeds we are a duplicate; if it fails, its error propagates.
    const pending = inFlight.get(id);
    if (pending) {
      await pending;
      return 'duplicate';
    }

    // Rule 1 / 4 / 5: run the handler. Wrapping in an async IIFE turns a
    // synchronous throw into a rejection. The map entry is set synchronously,
    // before any other call can observe the id.
    const attempt = (async () => {
      await handler(event);
    })();
    inFlight.set(id, attempt);

    try {
      await attempt;
      completed.add(id);
      return 'processed';
    } finally {
      // Rule 4: on failure the id is not marked processed, so a later call retries.
      inFlight.delete(id);
    }
  };
}
