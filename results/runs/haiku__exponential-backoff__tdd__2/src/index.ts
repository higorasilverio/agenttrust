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

const defaultSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const isNonNegativeFinite = (n: number) => Number.isFinite(n) && n >= 0;

function validate(options: RetryOptions): void {
  const { maxAttempts, baseDelayMs, maxDelayMs, factor = DEFAULT_FACTOR } = options;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new RangeError(`maxAttempts must be an integer >= 1, got ${maxAttempts}`);
  }
  if (!isNonNegativeFinite(baseDelayMs)) {
    throw new RangeError(`baseDelayMs must be finite and >= 0, got ${baseDelayMs}`);
  }
  if (!isNonNegativeFinite(maxDelayMs)) {
    throw new RangeError(`maxDelayMs must be finite and >= 0, got ${maxDelayMs}`);
  }
  if (!Number.isFinite(factor) || factor < 1) {
    throw new RangeError(`factor must be finite and >= 1, got ${factor}`);
  }
}

export async function retry<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  validate(options);
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (error) {
      const canRetry = attempt < options.maxAttempts && (options.shouldRetry?.(error, attempt) ?? true);
      if (!canRetry) throw error;
      const factor = options.factor ?? DEFAULT_FACTOR;
      const delayMs = Math.min(options.maxDelayMs, options.baseDelayMs * factor ** (attempt - 1));
      await (options.sleep ?? defaultSleep)(delayMs);
    }
  }
}
