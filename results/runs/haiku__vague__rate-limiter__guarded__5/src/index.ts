export type RateLimiterOptions = {
  /** Max allowed requests per key inside the window. */
  limit: number;
  windowMs: number;
  /** Clock in milliseconds. Default: Date.now. */
  now?: () => number;
};

export type Decision = {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
};

export type RateLimiter = {
  tryAcquire(key: string): Decision;
};

export function createRateLimiter(options: RateLimiterOptions): RateLimiter {
  const { limit, windowMs } = options;

  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError('limit must be a positive integer');
  }
  if (typeof windowMs !== 'number' || !Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError('windowMs must be a positive finite number');
  }
  if (options.now !== undefined && typeof options.now !== 'function') {
    throw new RangeError('now must be a function');
  }

  const now = options.now ?? Date.now;

  // Sliding log: per key, the timestamps of accepted requests still inside the window.
  // Rejected requests are never recorded, so they do not count against the limit.
  const log = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const t = now();
      // A request stops counting exactly `windowMs` after it was made.
      const stamps = (log.get(key) ?? []).filter((ts) => t - ts < windowMs);

      if (stamps.length < limit) {
        stamps.push(t);
        log.set(key, stamps);
        return { allowed: true, remaining: limit - stamps.length, retryAfterMs: 0 };
      }

      log.set(key, stamps);
      // Oldest accepted request is the first to expire; that frees a slot.
      const retryAfterMs = stamps[0] + windowMs - t;
      return { allowed: false, remaining: 0, retryAfterMs };
    },
  };
}
