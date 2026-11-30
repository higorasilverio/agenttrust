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

  /** Allowed-request timestamps per key, oldest first. */
  const hits = new Map<string, number[]>();
  /** Latest time observed; used so time never goes backwards. */
  let lastTime = -Infinity;

  function readTime(): number {
    const raw = clock();
    if (raw > lastTime) lastTime = raw;
    return lastTime;
  }

  return {
    tryAcquire(key: string): Decision {
      const t = readTime();
      // Window is (t - windowMs, t]: entries at or before t - windowMs have expired.
      const windowStart = t - windowMs;

      let stamps = hits.get(key);
      if (stamps) {
        let drop = 0;
        while (drop < stamps.length && stamps[drop] <= windowStart) drop++;
        if (drop > 0) stamps.splice(0, drop);
      } else {
        stamps = [];
        hits.set(key, stamps);
      }

      if (stamps.length < limit) {
        stamps.push(t);
        return {
          allowed: true,
          remaining: limit - stamps.length,
          retryAfterMs: 0,
        };
      }

      // Rejected: wait until the oldest counted request leaves the window.
      const oldest = stamps[0];
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: oldest + windowMs - t,
      };
    },
  };
}
