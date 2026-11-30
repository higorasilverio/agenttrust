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

const DEFAULT_FACTOR = 2;

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

/** Returns a description of the first invalid option, or undefined if all are valid. */
function validate(options: RetryOptions): string | undefined {
  const { maxAttempts, baseDelayMs, maxDelayMs, factor = DEFAULT_FACTOR } = options;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    return 'maxAttempts must be an integer >= 1';
  }
  if (!Number.isFinite(baseDelayMs) || baseDelayMs < 0) {
    return 'baseDelayMs must be a finite number >= 0';
  }
  if (!Number.isFinite(maxDelayMs) || maxDelayMs < 0) {
    return 'maxDelayMs must be a finite number >= 0';
  }
  if (!Number.isFinite(factor) || factor < 1) {
    return 'factor must be a finite number >= 1';
  }
  return undefined;
}

export function retry<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  const problem = validate(options);
  if (problem !== undefined) {
    return Promise.reject(new RangeError(problem));
  }

  const {
    maxAttempts,
    baseDelayMs,
    maxDelayMs,
    factor = DEFAULT_FACTOR,
    shouldRetry = () => true,
    sleep = defaultSleep,
  } = options;

  return (async () => {
    let delay = baseDelayMs;
    for (let attempt = 1; ; attempt++) {
      try {
        return await fn(attempt);
      } catch (error) {
        if (attempt >= maxAttempts || !shouldRetry(error, attempt)) {
          throw error;
        }
        await sleep(Math.min(delay, maxDelayMs));
        delay *= factor;
      }
    }
  })();
}
