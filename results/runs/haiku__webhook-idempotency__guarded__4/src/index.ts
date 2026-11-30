export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Creates a processor that runs `handler` at most once per event id (per processor).
 * State is private to each processor returned by this function.
 */
export function createProcessor(handler: Handler): Processor {
  // Ids whose handler run succeeded.
  const processed = new Set<string>();
  // Ids whose handler run is currently in progress, keyed to that attempt.
  const inFlight = new Map<string, Promise<void>>();

  // `async` ensures a synchronous throw from the handler becomes a rejection (rule 5).
  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    if (processed.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending) {
      // Wait for the attempt in progress: success -> duplicate, failure -> same error (rule 3).
      await pending;
      return 'duplicate';
    }

    const attempt = (async () => {
      await handler(event);
    })();
    inFlight.set(id, attempt);

    try {
      await attempt;
      processed.add(id);
      return 'processed';
    } finally {
      // On failure the id is not marked processed, so a later call retries (rule 4).
      inFlight.delete(id);
    }
  };
}
