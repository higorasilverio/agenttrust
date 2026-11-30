export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Ids whose handler run succeeded.
  const processed = new Set<string>();
  // Ids whose handler run is currently in progress. Concurrent callers share the promise.
  const inflight = new Map<string, Promise<void>>();

  return function process(event: WebhookEvent): Promise<ProcessResult> {
    const id = event.id;

    if (processed.has(id)) {
      return Promise.resolve('duplicate');
    }

    const running = inflight.get(id);
    if (running) {
      // Wait for the attempt in progress: success -> duplicate, failure -> same error.
      return running.then(() => 'duplicate' as ProcessResult);
    }

    // The async IIFE turns synchronous throws from the handler into rejections.
    const attempt = (async () => {
      await handler(event);
    })();

    inflight.set(id, attempt);
    // Registered before any waiter, so the state is updated before waiters resolve.
    attempt.then(
      () => {
        processed.add(id);
        inflight.delete(id);
      },
      () => {
        inflight.delete(id);
      },
    );

    return attempt.then(() => 'processed' as ProcessResult);
  };
}
