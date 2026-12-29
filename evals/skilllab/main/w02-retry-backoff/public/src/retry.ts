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
  throw new Error('not implemented');
}
