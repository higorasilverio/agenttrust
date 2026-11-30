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

function validate(options: RetryOptions, factor: number): void {
  if (!Number.isInteger(options.maxAttempts) || options.maxAttempts < 1) {
    throw new RangeError(`maxAttempts must be an integer >= 1, got ${options.maxAttempts}`);
  }
  if (!Number.isFinite(options.baseDelayMs) || options.baseDelayMs < 0) {
    throw new RangeError(`baseDelayMs must be a finite number >= 0, got ${options.baseDelayMs}`);
  }
  if (!Number.isFinite(options.maxDelayMs) || options.maxDelayMs < 0) {
    throw new RangeError(`maxDelayMs must be a finite number >= 0, got ${options.maxDelayMs}`);
  }
  if (!Number.isFinite(factor) || factor < 1) {
    throw new RangeError(`factor must be a finite number >= 1, got ${factor}`);
  }
}

/**
 * Runs `fn` until it succeeds, retrying with exponential backoff.
 *
 * The delay before retry n (n = 1 for the wait after the first failure) is
 * `min(baseDelayMs * factor^(n - 1), maxDelayMs)`.
 *
 * Gives up after `maxAttempts` total attempts, or as soon as `shouldRetry`
 * returns false, and rethrows the last error. `shouldRetry` is only consulted
 * when another attempt would otherwise be made.
 *
 * Invalid options throw a RangeError before `fn` is ever called.
 */
export async function retry<T>(
  fn: (attempt: number) => Promise<T> | T,
  options: RetryOptions,
): Promise<T> {
  const factor = options.factor ?? 2;
  validate(options, factor);

  const sleep = options.sleep ?? defaultSleep;

  for (let attempt = 1; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (error) {
      if (attempt >= options.maxAttempts) {
        throw error;
      }
      if (options.shouldRetry && !options.shouldRetry(error, attempt)) {
        throw error;
      }
      const delay = Math.min(options.baseDelayMs * factor ** (attempt - 1), options.maxDelayMs);
      await sleep(delay);
    }
  }
}
