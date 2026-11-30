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

  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError(`limit must be a positive integer, got ${limit}`);
  }
  if (typeof windowMs !== 'number' || !Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError(`windowMs must be a positive finite number, got ${windowMs}`);
  }
  if (typeof now !== 'function') {
    throw new RangeError('now must be a function returning a number');
  }

  // Per key: timestamps of accepted requests still inside the window, oldest first.
  // Rejected requests are never recorded, so this never holds more than `limit` entries.
  const accepted = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const current = now();
      let timestamps = accepted.get(key) ?? [];

      // A request stops counting exactly `windowMs` after it was made:
      // it is still counted only while current - ts < windowMs.
      const firstLive = timestamps.findIndex((ts) => current - ts < windowMs);
      timestamps = firstLive === -1 ? [] : timestamps.slice(firstLive);

      if (timestamps.length < limit) {
        timestamps.push(current);
        accepted.set(key, timestamps);
        return {
          allowed: true,
          remaining: limit - timestamps.length,
          retryAfterMs: 0,
        };
      }

      // Window is full (length === limit >= 1): wait until the oldest counted request expires.
      accepted.set(key, timestamps);
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: timestamps[0] + windowMs - current,
      };
    },
  };
}
