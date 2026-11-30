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

/** Delay after failed attempt number `attempt` (1-based): min(maxDelayMs, baseDelayMs * factor^(attempt - 1)). */
function delayFor(attempt: number, baseDelayMs: number, maxDelayMs: number, factor: number): number {
  if (baseDelayMs === 0) return 0;
  const raw = baseDelayMs * Math.pow(factor, attempt - 1);
  return Math.min(maxDelayMs, raw);
}

export function retry<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  return (async (): Promise<T> => {
    const factor = options.factor ?? 2;
    validate(options, factor);

    const { maxAttempts, baseDelayMs, maxDelayMs } = options;
    const shouldRetry = options.shouldRetry ?? (() => true);
    const sleep = options.sleep ?? defaultSleep;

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
