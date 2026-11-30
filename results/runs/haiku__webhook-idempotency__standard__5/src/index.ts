export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Event ids whose handler finished successfully. Per-processor state.
  const processed = new Set<string>();
  // Event ids whose handler is currently running, mapped to that attempt.
  const inFlight = new Map<string, Promise<void>>();

  function runAttempt(event: WebhookEvent): Promise<void> {
    // The async wrapper turns synchronous throws from the handler into rejections.
    // The leading await guarantees the caller registers `attempt` in inFlight
    // before the finally block below can run, even if the handler throws synchronously.
    const attempt = (async () => {
      await undefined;
      try {
        await handler(event);
        processed.add(event.id);
      } finally {
        inFlight.delete(event.id);
      }
    })();
    return attempt;
  }

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    if (processed.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending) {
      // Wait for the attempt in progress: success -> duplicate, failure -> same error.
      await pending;
      return 'duplicate';
    }

    const attempt = runAttempt(event);
    inFlight.set(id, attempt);
    await attempt;
    return 'processed';
  };
}
