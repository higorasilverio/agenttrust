export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Per-processor state (rule 7).
  // Ids whose handler attempt succeeded (rule 2).
  const processed = new Set<string>();
  // Attempts currently running, keyed by event id (rule 3).
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    // async function: any throw below becomes a rejection, never a sync throw (rule 5).
    const id = event.id;

    if (processed.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending !== undefined) {
      // Wait for the attempt in progress: success -> duplicate, failure -> same error (rule 3).
      await pending;
      return 'duplicate';
    }

    // Run the handler. A synchronous throw inside the async IIFE becomes a rejection (rule 5).
    const attempt = (async () => {
      await handler(event);
    })();
    inFlight.set(id, attempt);

    try {
      await attempt;
      // Marked processed only on success (rule 4).
      processed.add(id);
      return 'processed';
    } finally {
      // Runs in the same synchronous step as processed.add, so there is no gap
      // where a new call could see neither state. On failure the id is free to retry (rule 4).
      inFlight.delete(id);
    }
  };
}
