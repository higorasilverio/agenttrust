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

function validate(options: RetryOptions): Required<Pick<RetryOptions, 'factor'>> & RetryOptions {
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
  return { ...options, factor };
}

async function run<T>(
  fn: (attempt: number) => Promise<T> | T,
  opts: RetryOptions & { factor: number },
): Promise<T> {
  const sleep = opts.sleep ?? defaultSleep;

  // Running wait, capped at every step so it stays finite (factor^n alone can overflow to Infinity,
  // and 0 * Infinity is NaN).
  let wait = Math.min(opts.baseDelayMs, opts.maxDelayMs);

  for (let attempt = 1; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (error) {
      if (attempt >= opts.maxAttempts) {
        throw error;
      }
      if (opts.shouldRetry && !opts.shouldRetry(error, attempt)) {
        throw error;
      }
      await sleep(wait);
      wait = Math.min(wait * opts.factor, opts.maxDelayMs);
    }
  }
}

/**
 * Retries `fn` with exponential backoff.
 *
 * `fn` receives the attempt number (1 for the first try). Between failed attempts
 * the wait is `baseDelayMs * factor^(n-1)` (n = failed attempt), capped at `maxDelayMs`.
 * Gives up after `maxAttempts` total attempts, or when `shouldRetry(error, attempt)`
 * returns false, rethrowing the last error.
 *
 * Invalid options reject with a `RangeError` before `fn` is called.
 */
export function retry<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  let validated: RetryOptions & { factor: number };
  try {
    validated = validate(options);
  } catch (error) {
    return Promise.reject(error);
  }
  return run(fn, validated);
}
