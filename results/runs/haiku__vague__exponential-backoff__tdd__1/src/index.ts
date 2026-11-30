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

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

function validate(options: RetryOptions): RangeError | undefined {
  const { maxAttempts, baseDelayMs, maxDelayMs, factor = 2 } = options;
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
  return undefined;
}

export function retry<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  const invalid = validate(options);
  if (invalid) return Promise.reject(invalid);

  const {
    maxAttempts,
    baseDelayMs,
    maxDelayMs,
    factor = 2,
    shouldRetry = () => true,
    sleep = defaultSleep,
  } = options;

  return (async () => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await fn(attempt);
      } catch (error) {
        if (attempt >= maxAttempts || !shouldRetry(error, attempt)) {
          throw error;
        }
        const delay = Math.min(baseDelayMs * factor ** (attempt - 1), maxDelayMs);
        await sleep(delay);
      }
    }
  })();
}
