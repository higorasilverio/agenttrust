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
  if (typeof options !== 'object' || options === null) {
    throw new RangeError('options must be an object');
  }
  const { limit, windowMs } = options;
  const now = options.now ?? Date.now;

  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError(`limit must be a positive integer, got ${limit}`);
  }
  if (typeof windowMs !== 'number' || !Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError(`windowMs must be a positive finite number, got ${windowMs}`);
  }
  if (typeof now !== 'function') {
    throw new RangeError('now must be a function');
  }

  // Per key: timestamps (ms, ascending) of accepted requests still inside the window.
  const hits = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const current = now();
      const cutoff = current - windowMs;

      let timestamps = hits.get(key) ?? [];
      // A request made at time t stops counting exactly at t + windowMs,
      // so it is kept only while t > cutoff.
      let start = 0;
      while (start < timestamps.length && timestamps[start] <= cutoff) {
        start++;
      }
      if (start > 0) {
        timestamps = timestamps.slice(start);
      }

      if (timestamps.length >= limit) {
        // Rejected requests are not recorded. Retry once the oldest
        // accepted request leaves the window.
        if (timestamps.length === 0) {
          hits.delete(key);
        } else {
          hits.set(key, timestamps);
        }
        const retryAfterMs = timestamps[0] + windowMs - current;
        return { allowed: false, remaining: 0, retryAfterMs };
      }

      timestamps.push(current);
      hits.set(key, timestamps);
      return {
        allowed: true,
        remaining: limit - timestamps.length,
        retryAfterMs: 0,
      };
    },
  };
}
