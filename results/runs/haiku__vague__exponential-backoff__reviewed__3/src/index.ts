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

// setTimeout treats delays above 2^31 - 1 ms as 1 ms, so long waits are split into chunks.
const MAX_TIMER_MS = 2_147_483_647;

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    const wait = (remaining: number) => {
      const chunk = Math.min(remaining, MAX_TIMER_MS);
      setTimeout(() => {
        if (remaining - chunk > 0) wait(remaining - chunk);
        else resolve();
      }, chunk);
    };
    wait(ms);
  });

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
 * Retries `fn` with exponential backoff.
 *
 * The wait after the n-th failed attempt is `baseDelayMs * factor^(n-1)`,
 * capped at `maxDelayMs`. Gives up after `maxAttempts` total attempts, or as
 * soon as `shouldRetry` returns false, and rethrows the last error.
 */
export function retry<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  // Validate synchronously so bad options reject before any work is done.
  validate(options);

  const {
    maxAttempts,
    baseDelayMs,
    maxDelayMs,
    factor = 2,
    shouldRetry = () => true,
    sleep = defaultSleep,
  } = options;

  return (async () => {
    // Multiply iteratively and cap each step: factor^n overflows to Infinity,
    // and 0 * Infinity is NaN, so a direct power formula breaks for large attempt counts.
    let delay = Math.min(baseDelayMs, maxDelayMs);
    for (let attempt = 1; ; attempt++) {
      try {
        return await fn(attempt);
      } catch (error) {
        if (attempt >= maxAttempts || !shouldRetry(error, attempt)) {
          throw error;
        }
        await sleep(delay);
        delay = Math.min(delay * factor, maxDelayMs);
      }
    }
  })();
}
