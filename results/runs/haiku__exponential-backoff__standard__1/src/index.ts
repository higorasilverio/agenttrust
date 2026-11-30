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

function validate(options: RetryOptions): RangeError | null {
  const { maxAttempts, baseDelayMs, maxDelayMs } = options;
  const factor = options.factor ?? 2;

  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    return new RangeError(`maxAttempts must be an integer >= 1, got ${maxAttempts}`);
  }
  if (!Number.isFinite(baseDelayMs) || baseDelayMs < 0) {
    return new RangeError(`baseDelayMs must be a finite number >= 0, got ${baseDelayMs}`);
  }
  if (!Number.isFinite(maxDelayMs) || maxDelayMs < 0) {
    return new RangeError(`maxDelayMs must be a finite number >= 0, got ${maxDelayMs}`);
  }
  if (!Number.isFinite(factor) || factor < 1) {
    return new RangeError(`factor must be a finite number >= 1, got ${factor}`);
  }
  return null;
}

export function retry<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  const invalid = validate(options);
  if (invalid) {
    return Promise.reject(invalid);
  }

  const { maxAttempts, baseDelayMs, maxDelayMs, shouldRetry, sleep } = options;
  const factor = options.factor ?? 2;
  const wait = sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  return (async () => {
    let attempt = 1;
    for (;;) {
      try {
        return await fn(attempt);
      } catch (error) {
        if (attempt >= maxAttempts) {
          throw error;
        }
        if (shouldRetry && !shouldRetry(error, attempt)) {
          throw error;
        }
        const delayMs = baseDelayMs === 0 ? 0 : Math.min(maxDelayMs, baseDelayMs * Math.pow(factor, attempt - 1));
        await wait(delayMs);
        attempt++;
      }
    }
  })();
}
