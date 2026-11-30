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

export async function retry<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  const { maxAttempts, baseDelayMs, maxDelayMs } = options;
  const factor = options.factor ?? 2;
  const shouldRetry = options.shouldRetry ?? (() => true);
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));

  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new RangeError('maxAttempts must be an integer >= 1');
  }
  if (typeof baseDelayMs !== 'number' || !Number.isFinite(baseDelayMs) || baseDelayMs < 0) {
    throw new RangeError('baseDelayMs must be a finite number >= 0');
  }
  if (typeof maxDelayMs !== 'number' || !Number.isFinite(maxDelayMs) || maxDelayMs < 0) {
    throw new RangeError('maxDelayMs must be a finite number >= 0');
  }
  if (typeof factor !== 'number' || !Number.isFinite(factor) || factor < 1) {
    throw new RangeError('factor must be a finite number >= 1');
  }

  for (let attempt = 1; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (error) {
      if (attempt >= maxAttempts || !shouldRetry(error, attempt)) throw error;
      await sleep(Math.min(maxDelayMs, baseDelayMs * Math.pow(factor, attempt - 1)));
    }
  }
}
