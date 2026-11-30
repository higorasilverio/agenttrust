export type WebhookEvent = { id: string; payload?: unknown };
export type Handler = (event: WebhookEvent) => Promise<void> | void;
export type ProcessResult = 'processed' | 'duplicate';
export type Processor = (event: WebhookEvent) => Promise<ProcessResult>;

export function createProcessor(handler: Handler): Processor {
  // Event ids whose handler run succeeded.
  const processed = new Set<string>();
  // Event ids with an attempt currently running -> promise of that attempt.
  const inFlight = new Map<string, Promise<void>>();

  return function process(event: WebhookEvent): Promise<ProcessResult> {
    try {
      const id = event.id;

      if (processed.has(id)) {
        return Promise.resolve('duplicate');
      }

      const pending = inFlight.get(id);
      if (pending !== undefined) {
        // Wait for the attempt in progress: same outcome, or 'duplicate' on success.
        return pending.then(() => 'duplicate' as const);
      }

      // Register the attempt before running the handler so that re-entrant
      // or concurrent calls for the same id see it.
      let settle!: { ok: () => void; fail: (err: unknown) => void };
      const attempt = new Promise<void>((resolve, reject) => {
        settle = { ok: resolve, fail: reject };
      });
      inFlight.set(id, attempt);

      try {
        Promise.resolve(handler(event)).then(settle.ok, settle.fail);
      } catch (err) {
        settle.fail(err);
      }

      return attempt.then(
        () => {
          inFlight.delete(id);
          processed.add(id);
          return 'processed' as const;
        },
        (err: unknown) => {
          inFlight.delete(id);
          throw err;
        },
      );
    } catch (err) {
      return Promise.reject(err);
    }
  };
}
