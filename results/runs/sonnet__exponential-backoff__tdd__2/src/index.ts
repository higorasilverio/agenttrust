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

export function retry<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  return run(fn, options);
}

function validate(options: RetryOptions): void {
  const { maxAttempts, baseDelayMs, maxDelayMs, factor = 2 } = options;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new RangeError('maxAttempts must be an integer >= 1');
  }
  if (!Number.isFinite(baseDelayMs) || baseDelayMs < 0) {
    throw new RangeError('baseDelayMs must be a finite number >= 0');
  }
  if (!Number.isFinite(maxDelayMs) || maxDelayMs < 0) {
    throw new RangeError('maxDelayMs must be a finite number >= 0');
  }
  if (!Number.isFinite(factor) || factor < 1) {
    throw new RangeError('factor must be a finite number >= 1');
  }
}

async function run<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  validate(options);
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (error) {
      if (attempt >= options.maxAttempts) throw error;
      const shouldRetry = options.shouldRetry ?? (() => true);
      if (!shouldRetry(error, attempt)) throw error;
      const factor = options.factor ?? 2;
      const delay = Math.min(options.maxDelayMs, options.baseDelayMs * factor ** (attempt - 1));
      const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
      await sleep(delay);
    }
  }
}
