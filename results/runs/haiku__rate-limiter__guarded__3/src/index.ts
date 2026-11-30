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
  const allowedByKey = new Map<string, number[]>();
  let lastTime = -Infinity;

  return {
    tryAcquire(key: string): Decision {
      // Time never goes backwards: clamp to the latest time seen.
      lastTime = Math.max(lastTime, clock());
      const t = lastTime;

      let stamps = allowedByKey.get(key);
      if (stamps === undefined) {
        stamps = [];
        allowedByKey.set(key, stamps);
      }

      // Keep only timestamps inside (t - windowMs, t]: the start is exclusive.
      const windowStart = t - windowMs;
      let drop = 0;
      while (drop < stamps.length && stamps[drop]! <= windowStart) {
        drop++;
      }
      if (drop > 0) {
        stamps.splice(0, drop);
      }

      if (stamps.length < limit) {
        stamps.push(t);
        return {
          allowed: true,
          remaining: limit - stamps.length,
          retryAfterMs: 0,
        };
      }

      // Rejected requests are not recorded. The oldest counted request
      // leaves the window at oldest + windowMs.
      const oldest = stamps[0]!;
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: oldest + windowMs - t,
      };
    },
  };
}
