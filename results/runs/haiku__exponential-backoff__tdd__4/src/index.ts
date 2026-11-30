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

function isNonNegativeFinite(value: number): boolean {
  return Number.isFinite(value) && value >= 0;
}

function validate(options: RetryOptions, factor: number): RangeError | null {
  const { maxAttempts, baseDelayMs, maxDelayMs } = options;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    return new RangeError(`maxAttempts must be an integer >= 1, got ${maxAttempts}`);
  }
  if (!isNonNegativeFinite(baseDelayMs)) {
    return new RangeError(`baseDelayMs must be a finite number >= 0, got ${baseDelayMs}`);
  }
  if (!isNonNegativeFinite(maxDelayMs)) {
    return new RangeError(`maxDelayMs must be a finite number >= 0, got ${maxDelayMs}`);
  }
  if (!Number.isFinite(factor) || factor < 1) {
    return new RangeError(`factor must be a finite number >= 1, got ${factor}`);
  }
  return null;
}

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export function retry<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  const factor = options.factor ?? 2;
  const error = validate(options, factor);
  if (error) {
    return Promise.reject(error);
  }

  const { maxAttempts, baseDelayMs, maxDelayMs } = options;
  const shouldRetry = options.shouldRetry ?? (() => true);
  const sleep = options.sleep ?? defaultSleep;

  const run = async (): Promise<T> => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await fn(attempt);
      } catch (err) {
        if (attempt >= maxAttempts || !shouldRetry(err, attempt)) {
          throw err;
        }
        const delayMs = Math.min(maxDelayMs, baseDelayMs * factor ** (attempt - 1));
        await sleep(delayMs);
      }
    }
  };

  return run();
}
