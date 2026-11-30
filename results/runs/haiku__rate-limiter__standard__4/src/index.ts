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
    throw new RangeError(`windowMs must be finite and > 0, got ${windowMs}`);
  }

  const clock = options.now ?? Date.now;

  /** Timestamps of allowed requests per key, oldest first. */
  const hits = new Map<string, number[]>();
  let lastNow = -Infinity;

  return {
    tryAcquire(key: string): Decision {
      // Time never goes backwards: clamp to the latest value seen.
      const reading = clock();
      if (reading > lastNow) lastNow = reading;
      const t = lastNow;

      let stamps = hits.get(key);
      if (stamps === undefined) {
        stamps = [];
        hits.set(key, stamps);
      }

      // Window is (t - windowMs, t]: drop entries at or before the exclusive start.
      const windowStart = t - windowMs;
      let firstInWindow = 0;
      while (firstInWindow < stamps.length && stamps[firstInWindow] <= windowStart) {
        firstInWindow++;
      }
      if (firstInWindow > 0) stamps.splice(0, firstInWindow);

      if (stamps.length < limit) {
        stamps.push(t);
        return {
          allowed: true,
          remaining: limit - stamps.length,
          retryAfterMs: 0,
        };
      }

      // Rejected: the oldest counted request is stamps[0] (exists since limit >= 1).
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: stamps[0] + windowMs - t,
      };
    },
  };
}
