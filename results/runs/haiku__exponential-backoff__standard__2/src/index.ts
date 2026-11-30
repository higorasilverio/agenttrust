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

function validate(options: RetryOptions): { factor: number } {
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
  return { factor };
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function retry<T>(
  fn: (attempt: number) => Promise<T> | T,
  options: RetryOptions,
): Promise<T> {
  const { factor } = validate(options);
  const shouldRetry = options.shouldRetry ?? (() => true);
  const sleep = options.sleep ?? defaultSleep;

  for (let attempt = 1; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (error) {
      if (attempt >= options.maxAttempts || !shouldRetry(error, attempt)) {
        throw error;
      }
      // Guard against 0 * Infinity = NaN when factor^(n-1) overflows.
      const grown =
        options.baseDelayMs === 0
          ? 0
          : options.baseDelayMs * factor ** (attempt - 1);
      const delayMs = Math.min(options.maxDelayMs, grown);
      await sleep(delayMs);
    }
  }
}
