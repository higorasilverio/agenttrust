export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

/**
 * Wraps `handler` so that it runs at most once per event id.
 *
 * - A new event: the handler runs; resolves `'processed'` on success.
 * - An event already handled successfully: resolves `'duplicate'` without running the handler.
 * - An event whose handler is still running: waits for that run. Resolves `'duplicate'`
 *   if it succeeds, or rejects with the same error if it fails.
 * - A handler failure (sync throw or rejection) is rethrown to the caller and the event
 *   is NOT recorded as handled, so a later redelivery runs the handler again.
 */
export function createProcessor(handler: Handler): Processor {
  // Event ids whose handler completed successfully.
  const handled = new Set<string>();
  // Event ids whose handler is currently running.
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    if (handled.has(id)) {
      return 'duplicate';
    }

    const running = inFlight.get(id);
    if (running) {
      await running; // rethrows the first run's error if it failed
      return 'duplicate';
    }

    const run = (async () => {
      await handler(event);
    })();
    inFlight.set(id, run);

    try {
      await run;
      handled.add(id);
      return 'processed';
    } finally {
      inFlight.delete(id);
    }
  };
}
