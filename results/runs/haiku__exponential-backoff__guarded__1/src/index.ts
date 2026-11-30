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

function validate(options: RetryOptions, factor: number): RangeError | null {
  const { maxAttempts, baseDelayMs, maxDelayMs } = options;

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

/** Delay after failed attempt number `attempt`: min(maxDelayMs, baseDelayMs * factor^(attempt - 1)). */
function delayFor(attempt: number, baseDelayMs: number, maxDelayMs: number, factor: number): number {
  if (baseDelayMs === 0) {
    return 0;
  }
  return Math.min(maxDelayMs, baseDelayMs * Math.pow(factor, attempt - 1));
}

export function retry<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  const factor = options.factor ?? 2;
  const error = validate(options, factor);
  if (error) {
    return Promise.reject(error);
  }

  const { maxAttempts, baseDelayMs, maxDelayMs, shouldRetry, sleep = defaultSleep } = options;

  return (async (): Promise<T> => {
    for (let attempt = 1; ; attempt++) {
      try {
        // `await` inside try also catches synchronous throws from fn.
        return await fn(attempt);
      } catch (err) {
        if (attempt >= maxAttempts) {
          throw err;
        }
        if (shouldRetry && !shouldRetry(err, attempt)) {
          throw err;
        }
        await sleep(delayFor(attempt, baseDelayMs, maxDelayMs, factor));
      }
    }
  })();
}
