export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Ids whose handler run succeeded.
  const processed = new Set<string>();
  // Ids currently being handled, mapped to the shared attempt promise.
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    // Rule 2: already processed successfully.
    if (processed.has(event.id)) {
      return 'duplicate';
    }

    // Rule 3: an attempt is in progress; wait for it and share its outcome.
    const pending = inFlight.get(event.id);
    if (pending) {
      await pending; // rejects with the same error if the attempt failed
      return 'duplicate';
    }

    // Rule 1: first sighting. Register the attempt synchronously so that
    // concurrent calls see it. The async IIFE turns synchronous throws
    // from the handler into rejections (rule 5).
    const attempt = (async () => {
      await handler(event);
    })();
    inFlight.set(event.id, attempt);

    try {
      await attempt;
      processed.add(event.id);
      return 'processed';
    } finally {
      // Rule 4: on failure the id is not marked processed, so a later call retries.
      inFlight.delete(event.id);
    }
  };
}
