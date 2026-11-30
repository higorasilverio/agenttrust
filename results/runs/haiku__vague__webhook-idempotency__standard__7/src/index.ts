export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Event ids whose handler has completed successfully.
  const done = new Set<string>();
  // Event ids whose handler is currently running, so concurrent deliveries
  // wait for the same attempt instead of running the handler twice.
  const inFlight = new Map<string, Promise<void>>();

  return async function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    if (done.has(id)) {
      return 'duplicate';
    }

    const pending = inFlight.get(id);
    if (pending) {
      // If the in-flight attempt fails, this rejects with the same error,
      // so the caller never receives a success for an unhandled event.
      await pending;
      return 'duplicate';
    }

    // Wrapping in a promise turns synchronous throws into rejections too.
    const attempt = Promise.resolve().then(() => handler(event));
    inFlight.set(id, attempt);
    try {
      await attempt;
      done.add(id);
      return 'processed';
    } finally {
      // On failure this removes the marker, so a redelivery can retry.
      inFlight.delete(id);
    }
  };
}
