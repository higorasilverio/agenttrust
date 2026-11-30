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
    throw new RangeError(`limit must be an integer >= 1, got ${limit}`);
  }
  if (!Number.isFinite(windowMs) || !(windowMs > 0)) {
    throw new RangeError(`windowMs must be a finite number > 0, got ${windowMs}`);
  }

  const clock = options.now ?? Date.now;

  // Timestamps of allowed requests per key, kept sorted ascending.
  const hits = new Map<string, number[]>();
  let lastNow = -Infinity;

  return {
    tryAcquire(key: string): Decision {
      // Time never goes backwards: clamp to the latest value seen.
      const t = Math.max(clock(), lastNow);
      lastNow = t;

      const windowStart = t - windowMs; // exclusive
      let timestamps = hits.get(key) ?? [];

      // Drop requests that are no longer inside (windowStart, t].
      let firstInside = 0;
      while (firstInside < timestamps.length && timestamps[firstInside] <= windowStart) {
        firstInside++;
      }
      if (firstInside > 0) {
        timestamps = timestamps.slice(firstInside);
      }

      if (timestamps.length < limit) {
        timestamps.push(t);
        hits.set(key, timestamps);
        return {
          allowed: true,
          remaining: limit - timestamps.length,
          retryAfterMs: 0,
        };
      }

      // Rejected: do not record the request. Wait until the oldest counted
      // request leaves the window.
      if (timestamps.length === 0) {
        hits.delete(key);
      } else {
        hits.set(key, timestamps);
      }
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: timestamps[0] + windowMs - t,
      };
    },
  };
}
