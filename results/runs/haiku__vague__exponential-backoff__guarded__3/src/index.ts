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

/**
 * Validates options. Returns a RangeError describing the first problem found,
 * or undefined when the options are valid.
 */
function validate(options: unknown): RangeError | undefined {
  if (typeof options !== 'object' || options === null) {
    return new RangeError('retry: options must be an object');
  }
  const o = options as Partial<RetryOptions>;

  if (typeof o.maxAttempts !== 'number' || !Number.isInteger(o.maxAttempts) || o.maxAttempts < 1) {
    return new RangeError(`retry: maxAttempts must be an integer >= 1, got ${String(o.maxAttempts)}`);
  }
  if (typeof o.baseDelayMs !== 'number' || !Number.isFinite(o.baseDelayMs) || o.baseDelayMs < 0) {
    return new RangeError(`retry: baseDelayMs must be a finite number >= 0, got ${String(o.baseDelayMs)}`);
  }
  if (typeof o.maxDelayMs !== 'number' || !Number.isFinite(o.maxDelayMs) || o.maxDelayMs < 0) {
    return new RangeError(`retry: maxDelayMs must be a finite number >= 0, got ${String(o.maxDelayMs)}`);
  }
  if (o.factor !== undefined && (typeof o.factor !== 'number' || !Number.isFinite(o.factor) || o.factor < 1)) {
    return new RangeError(`retry: factor must be a finite number >= 1, got ${String(o.factor)}`);
  }
  if (o.shouldRetry !== undefined && typeof o.shouldRetry !== 'function') {
    return new RangeError('retry: shouldRetry must be a function when provided');
  }
  if (o.sleep !== undefined && typeof o.sleep !== 'function') {
    return new RangeError('retry: sleep must be a function when provided');
  }
  return undefined;
}

export function retry<T>(fn: (attempt: number) => Promise<T> | T, options: RetryOptions): Promise<T> {
  // Validate synchronously-before-any-work, but report through the returned promise
  // so callers handle it the same way as every other failure.
  const invalid = validate(options);
  if (invalid) {
    return Promise.reject(invalid);
  }

  const factor = options.factor ?? 2;
  const sleep = options.sleep ?? defaultSleep;
  const shouldRetry = options.shouldRetry ?? (() => true);

  return (async () => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await fn(attempt);
      } catch (error) {
        if (attempt >= options.maxAttempts || !shouldRetry(error, attempt)) {
          throw error;
        }
        // Delay after failed attempt n is baseDelayMs * factor^(n-1), capped at maxDelayMs.
        const delay = Math.min(options.baseDelayMs * factor ** (attempt - 1), options.maxDelayMs);
        await sleep(delay);
      }
    }
  })();
}
