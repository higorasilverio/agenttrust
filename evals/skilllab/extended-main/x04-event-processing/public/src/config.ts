export type ConsumerConfig = {
  /** Total number of handler runs for one event. Whole number, 1 or more. */
  maxAttempts: number;
  /** See "Late events" in docs/events.md. Whole number of milliseconds, 0 or more. */
  maxAgeMs: number;
  /** How long an id is remembered. Whole number of milliseconds, 1 or more. */
  dedupTtlMs: number;
};

export const DEFAULT_CONFIG: ConsumerConfig = {
  maxAttempts: 5,
  maxAgeMs: 6 * 60 * 60 * 1000,
  dedupTtlMs: 24 * 60 * 60 * 1000,
};

/** Throws a RangeError when a value is not allowed. */
export function checkConfig(config: ConsumerConfig): void {
  if (!Number.isInteger(config.maxAttempts) || config.maxAttempts < 1) throw new RangeError('maxAttempts must be a whole number, 1 or more');
  if (!Number.isInteger(config.maxAgeMs) || config.maxAgeMs < 0) throw new RangeError('maxAgeMs must be a whole number, 0 or more');
  if (!Number.isInteger(config.dedupTtlMs) || config.dedupTtlMs < 1) throw new RangeError('dedupTtlMs must be a whole number, 1 or more');
}
