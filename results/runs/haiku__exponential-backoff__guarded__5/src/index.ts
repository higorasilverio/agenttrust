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

function isFiniteNonNegative(value: number): boolean {
  return Number.isFinite(value) && value >= 0;
}

function validate(options: RetryOptions): RangeError | null {
  const { maxAttempts, baseDelayMs, maxDelayMs } = options;
  const factor = options.factor ?? 2;

  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    return new RangeError(`maxAttempts must be an integer >= 1, got ${maxAttempts}`);
  }
  if (!isFiniteNonNegative(baseDelayMs)) {
    return new RangeError(`baseDelayMs must be a finite number >= 0, got ${baseDelayMs}`);
  }
  if (!isFiniteNonNegative(maxDelayMs)) {
    return new RangeError(`maxDelayMs must be a finite number >= 0, got ${maxDelayMs}`);
  }
  if (!Number.isFinite(factor) || factor < 1) {
    return new RangeError(`factor must be a finite number >= 1, got ${factor}`);
  }
  return null;
}

function delayAfter(attempt: number, baseDelayMs: number, maxDelayMs: number, factor: number): number {
  if (baseDelayMs === 0) {
    return 0;
  }
  return Math.min(maxDelayMs, baseDelayMs * Math.pow(factor, attempt - 1));
}

export function retry<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  const validationError = validate(options);
  if (validationError) {
    return Promise.reject(validationError);
  }

  const { maxAttempts, baseDelayMs, maxDelayMs, shouldRetry, sleep } = options;
  const factor = options.factor ?? 2;
  const wait = sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  const run = async (attempt: number): Promise<T> => {
    let failure: unknown;
    try {
      return await fn(attempt);
    } catch (error) {
      failure = error;
    }

    if (attempt >= maxAttempts) {
      throw failure;
    }
    if (shouldRetry && !shouldRetry(failure, attempt)) {
      throw failure;
    }

    await wait(delayAfter(attempt, baseDelayMs, maxDelayMs, factor));
    return run(attempt + 1);
  };

  return run(1);
}
