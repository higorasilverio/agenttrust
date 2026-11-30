export type RetryOptions = {
  /** Total attempts, including the first one. */
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
  /** Default 2. */
  factor?: number;
  /** Default: always retry. */
  shouldRetry?: (error: unknown, attempt: number) => boolean;
  /** Default: setTimeout. */
  sleep?: (ms: number) => Promise<void>;
};

function validate(options: RetryOptions): number {
  const { maxAttempts, baseDelayMs, maxDelayMs } = options;
  const factor = options.factor ?? 2;

  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new RangeError(`maxAttempts must be an integer >= 1, got ${maxAttempts}`);
  }
  if (!Number.isFinite(baseDelayMs) || baseDelayMs < 0) {
    throw new RangeError(`baseDelayMs must be a finite number >= 0, got ${baseDelayMs}`);
  }
  if (!Number.isFinite(maxDelayMs) || maxDelayMs < 0) {
    throw new RangeError(`maxDelayMs must be a finite number >= 0, got ${maxDelayMs}`);
  }
  if (!Number.isFinite(factor) || factor < 1) {
    throw new RangeError(`factor must be a finite number >= 1, got ${factor}`);
  }
  return factor;
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export function retry<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  return (async () => {
    const factor = validate(options);
    const { maxAttempts, baseDelayMs, maxDelayMs, shouldRetry, sleep = defaultSleep } = options;

    for (let attempt = 1; ; attempt++) {
      try {
        // `await` also catches synchronous throws from fn.
        return await fn(attempt);
      } catch (error) {
        const hasAttemptsLeft = attempt < maxAttempts;
        const retryAllowed = shouldRetry ? shouldRetry(error, attempt) : true;
        if (!hasAttemptsLeft || !retryAllowed) {
          throw error;
        }
        const delayMs = Math.min(maxDelayMs, baseDelayMs * factor ** (attempt - 1));
        await sleep(delayMs);
      }
    }
  })();
}
