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
  const { maxAttempts, baseDelayMs, maxDelayMs } = options;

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

/** Delay after failed attempt number `n`: min(maxDelayMs, baseDelayMs * factor^(n-1)). */
function delayFor(n: number, baseDelayMs: number, maxDelayMs: number, factor: number): number {
  if (baseDelayMs === 0) return 0;
  return Math.min(maxDelayMs, baseDelayMs * Math.pow(factor, n - 1));
}

export function retry<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  const factor = options.factor ?? 2;
  const shouldRetry = options.shouldRetry ?? (() => true);
  const sleep = options.sleep ?? defaultSleep;

  const run = async (): Promise<T> => {
    validate(options, factor);

    for (let attempt = 1; ; attempt++) {
      try {
        // `await` inside try catches both rejected promises and synchronous throws.
        return await fn(attempt);
      } catch (error) {
        if (attempt >= options.maxAttempts || !shouldRetry(error, attempt)) {
          throw error;
        }
        await sleep(delayFor(attempt, options.baseDelayMs, options.maxDelayMs, factor));
      }
    }
  };

  // run() is async, so validation errors become a rejection instead of a sync throw.
  return run();
}
