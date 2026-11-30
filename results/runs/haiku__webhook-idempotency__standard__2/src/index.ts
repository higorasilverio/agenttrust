export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Per-processor state. Each instance has its own maps.
  // `done`: event ids whose handler attempt succeeded.
  // `inflight`: event id -> promise of the attempt currently running.
  const done = new Set<string>();
  const inflight = new Map<string, Promise<void>>();

  return function process(event: WebhookEvent): Promise<ProcessResult> {
    try {
      const id = event.id;

      if (done.has(id)) {
        return Promise.resolve('duplicate');
      }

      const running = inflight.get(id);
      if (running) {
        // Another attempt is in progress: wait for it. Success -> duplicate,
        // failure -> same error propagates.
        return running.then((): ProcessResult => 'duplicate');
      }

      // Start a new attempt. Register it in `inflight` before calling the
      // handler so re-entrant or concurrent calls see it.
      let resolveAttempt!: () => void;
      let rejectAttempt!: (err: unknown) => void;
      const attempt = new Promise<void>((resolve, reject) => {
        resolveAttempt = resolve;
        rejectAttempt = reject;
      });
      inflight.set(id, attempt);

      attempt.then(
        () => {
          inflight.delete(id);
          done.add(id);
        },
        () => {
          // Failure: not marked as processed, so a later call may retry.
          inflight.delete(id);
        },
      );

      try {
        // Promise.resolve(...) turns a sync return into a promise; a sync
        // throw is caught by the outer try and turned into a rejection.
        Promise.resolve(handler(event)).then(resolveAttempt, rejectAttempt);
      } catch (err) {
        rejectAttempt(err);
      }

      return attempt.then((): ProcessResult => 'processed');
    } catch (err) {
      return Promise.reject(err);
    }
  };
}
