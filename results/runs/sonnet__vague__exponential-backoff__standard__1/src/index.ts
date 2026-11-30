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

/**
 * Retries `fn` with exponential backoff. Invalid options produce a rejected
 * promise with a RangeError, and `fn` is never called.
 */
export function retry<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  const { maxAttempts, baseDelayMs, maxDelayMs, factor = 2, shouldRetry = () => true } = options;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  try {
    if (!Number.isInteger(maxAttempts) || maxAttempts < 1) throw new RangeError('maxAttempts must be an integer >= 1');
    if (!Number.isFinite(baseDelayMs) || baseDelayMs < 0) throw new RangeError('baseDelayMs must be a finite number >= 0');
    if (!Number.isFinite(maxDelayMs) || maxDelayMs < 0) throw new RangeError('maxDelayMs must be a finite number >= 0');
    if (!Number.isFinite(factor) || factor < 1) throw new RangeError('factor must be a finite number >= 1');
  } catch (e) {
    return Promise.reject(e);
  }
  return (async () => {
    let delay = baseDelayMs;
    for (let attempt = 1; ; attempt++) {
      try {
        return await fn(attempt);
      } catch (error) {
        if (attempt >= maxAttempts || !shouldRetry(error, attempt)) throw error;
        await sleep(Math.min(delay, maxDelayMs));
        delay = Math.min(delay * factor, maxDelayMs);
      }
    }
  })();
}
