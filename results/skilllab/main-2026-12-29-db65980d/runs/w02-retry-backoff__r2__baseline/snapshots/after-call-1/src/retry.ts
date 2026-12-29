export type RetryOptions = {
  /** Total number of calls of the operation, the first call included. Whole number, 1 or more. */
  maxAttempts: number;
  /** Wait after the first failed attempt, in milliseconds. Finite, 0 or more. */
  baseDelayMs: number;
  /** The wait is multiplied by this after every failed attempt. Finite, 1 or more. */
  factor: number;
  /** No wait is longer than this, in milliseconds. Finite, 0 or more. */
  maxDelayMs: number;
  /** The only way to wait. Resolves when the wait is over. */
  sleep: (ms: number) => Promise<void>;
  /** Optional. Return false to stop retrying after this error. */
  shouldRetry?: (error: unknown, attempt: number) => boolean;
};

/** Calls the operation until it succeeds or the attempts are used up. */
export async function retry<T>(operation: () => Promise<T>, options: RetryOptions): Promise<T> {
  const { maxAttempts, baseDelayMs, factor, maxDelayMs, sleep, shouldRetry } = options;

  if (!Number.isInteger(maxAttempts) || maxAttempts < 1) {
    throw new RangeError('maxAttempts must be a whole number, 1 or more');
  }
  assertFiniteAtLeast('baseDelayMs', baseDelayMs, 0);
  assertFiniteAtLeast('maxDelayMs', maxDelayMs, 0);
  assertFiniteAtLeast('factor', factor, 1);

  for (let attempt = 1; ; attempt++) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= maxAttempts || (shouldRetry && !shouldRetry(error, attempt))) {
        throw error;
      }
    }
    // A zero base stays zero: 0 * Infinity (overflowed power) would give NaN.
    const delay = baseDelayMs === 0 ? 0 : Math.min(baseDelayMs * factor ** (attempt - 1), maxDelayMs);
    await sleep(delay);
  }
}

function assertFiniteAtLeast(name: string, value: number, min: number): void {
  if (!Number.isFinite(value) || value < min) {
    throw new RangeError(`${name} must be a finite number, ${min} or more`);
  }
}
