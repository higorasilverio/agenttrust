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
  const now = options.now ?? Date.now;

  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1) {
    throw new RangeError(`limit must be a positive integer, got ${String(limit)}`);
  }
  if (typeof windowMs !== 'number' || !Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError(`windowMs must be a finite number greater than 0, got ${String(windowMs)}`);
  }
  if (typeof now !== 'function') {
    throw new RangeError('now must be a function returning a number');
  }

  // Sliding log: per key, the timestamps of accepted requests, oldest first.
  // Rejected requests are never recorded, so they do not count against the limit.
  const log = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const current = now();
      const timestamps = (log.get(key) ?? []).filter((t) => current - t < windowMs);

      if (timestamps.length < limit) {
        timestamps.push(current);
        log.set(key, timestamps);
        return {
          allowed: true,
          remaining: limit - timestamps.length,
          retryAfterMs: 0,
        };
      }

      // Rejected: the earliest accepted request leaves the window first.
      log.set(key, timestamps);
      const oldest = timestamps[0] as number;
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: oldest + windowMs - current,
      };
    },
  };
}
