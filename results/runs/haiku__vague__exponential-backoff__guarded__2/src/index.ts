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

function validateOptions(options: RetryOptions): void {
  const { maxAttempts, baseDelayMs, maxDelayMs, factor } = options;

  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new RangeError(`maxAttempts must be an integer >= 1, got ${maxAttempts}`);
  }
  if (!Number.isFinite(baseDelayMs) || baseDelayMs < 0) {
    throw new RangeError(`baseDelayMs must be a finite number >= 0, got ${baseDelayMs}`);
  }
  if (!Number.isFinite(maxDelayMs) || maxDelayMs < 0) {
    throw new RangeError(`maxDelayMs must be a finite number >= 0, got ${maxDelayMs}`);
  }
  if (factor !== undefined && (!Number.isFinite(factor) || factor < 1)) {
    throw new RangeError(`factor must be a finite number >= 1, got ${factor}`);
  }
}

/**
 * Wait time after the given failed attempt (1-based):
 * baseDelayMs * factor^(attempt - 1), never more than maxDelayMs.
 */
function delayFor(attempt: number, baseDelayMs: number, maxDelayMs: number, factor: number): number {
  let delay = Math.min(baseDelayMs, maxDelayMs);
  for (let i = 1; i < attempt; i++) {
    delay = Math.min(delay * factor, maxDelayMs);
  }
  return delay;
}

/**
 * Runs `fn` until it succeeds, retrying failures with exponential backoff.
 * Throws a RangeError synchronously (before calling `fn`) if options are invalid.
 * When giving up, rejects with the last error thrown by `fn`.
 */
export function retry<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  validateOptions(options);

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
        await sleep(delayFor(attempt, baseDelayMs, maxDelayMs, factor));
      }
    }
  })();
}
