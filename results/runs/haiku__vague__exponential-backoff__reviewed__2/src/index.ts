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

function validate(options: RetryOptions): void {
  const { maxAttempts, baseDelayMs, maxDelayMs, factor = 2 } = options;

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
}

/**
 * Runs `fn` until it succeeds, retrying failures with exponential backoff.
 *
 * The delay before retry n (n = 1 for the wait after the first failure) is
 * `min(maxDelayMs, baseDelayMs * factor ** (n - 1))`.
 *
 * Gives up after `maxAttempts` total attempts, or as soon as `shouldRetry`
 * returns false, and then rejects with the last error. Invalid options reject
 * with a `RangeError` before `fn` is called.
 */
export function retry<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  try {
    validate(options);
  } catch (error) {
    return Promise.reject(error);
  }

  const {
    maxAttempts,
    baseDelayMs,
    maxDelayMs,
    factor = 2,
    shouldRetry,
    sleep = defaultSleep,
  } = options;

  return (async () => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await fn(attempt);
      } catch (error) {
        if (attempt >= maxAttempts) {
          throw error;
        }
        if (shouldRetry && !shouldRetry(error, attempt)) {
          throw error;
        }
        const delay = Math.min(maxDelayMs, baseDelayMs * factor ** (attempt - 1));
        await sleep(delay);
      }
    }
  })();
}
