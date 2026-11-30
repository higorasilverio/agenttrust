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

const defaultSleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

function validate(o: RetryOptions): void {
  if (!o || typeof o !== 'object') throw new RangeError('options required');
  const { maxAttempts, baseDelayMs, maxDelayMs } = o;
  const factor = o.factor ?? 2;
  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) throw new RangeError('maxAttempts must be an integer >= 1');
  if (!Number.isFinite(baseDelayMs) || baseDelayMs < 0) throw new RangeError('baseDelayMs must be a finite number >= 0');
  if (!Number.isFinite(maxDelayMs) || maxDelayMs < 0) throw new RangeError('maxDelayMs must be a finite number >= 0');
  if (!Number.isFinite(factor) || factor < 1) throw new RangeError('factor must be a finite number >= 1');
  if (o.shouldRetry !== undefined && typeof o.shouldRetry !== 'function') throw new RangeError('shouldRetry must be a function');
  if (o.sleep !== undefined && typeof o.sleep !== 'function') throw new RangeError('sleep must be a function');
}

/** Invalid options reject with a RangeError before fn is called. */
export async function retry<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  validate(options);
  const { maxAttempts, baseDelayMs, maxDelayMs, factor = 2, shouldRetry, sleep = defaultSleep } = options;
  let delay = baseDelayMs;
  for (let attempt = 1; ; attempt++) {
    try {
      return await fn(attempt);
    } catch (error) {
      if (attempt >= maxAttempts || (shouldRetry && !shouldRetry(error, attempt))) throw error;
      await sleep(Math.min(delay, maxDelayMs));
      delay = Math.min(delay * factor, maxDelayMs);
    }
  }
}
