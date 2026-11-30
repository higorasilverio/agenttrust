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

const defaultSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function validate(o: RetryOptions): void {
  if (!Number.isInteger(o.maxAttempts) || o.maxAttempts < 1) {
    throw new RangeError('maxAttempts must be an integer >= 1');
  }
  if (!Number.isFinite(o.baseDelayMs) || o.baseDelayMs < 0) {
    throw new RangeError('baseDelayMs must be a finite number >= 0');
  }
  if (!Number.isFinite(o.maxDelayMs) || o.maxDelayMs < 0) {
    throw new RangeError('maxDelayMs must be a finite number >= 0');
  }
  if (o.factor !== undefined && (!Number.isFinite(o.factor) || o.factor < 1)) {
    throw new RangeError('factor must be a finite number >= 1');
  }
}

export async function retry<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  validate(options);
  const { maxAttempts, baseDelayMs, maxDelayMs, factor = 2, shouldRetry = () => true, sleep = defaultSleep } = options;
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
}
