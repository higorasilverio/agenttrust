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
    throw new RangeError('limit must be an integer >= 1');
  }
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError('windowMs must be a finite number > 0');
  }

  const clock = options.now ?? Date.now;
  const log = new Map<string, number[]>(); // allowed timestamps per key, oldest first
  let lastTime = -Infinity;

  return {
    tryAcquire(key: string): Decision {
      // Time never goes backwards.
      const t = Math.max(lastTime, clock());
      lastTime = t;

      // Window is (t - windowMs, t]: drop entries at or before t - windowMs.
      const stamps = (log.get(key) ?? []).filter((ts) => ts > t - windowMs);

      if (stamps.length >= limit) {
        log.set(key, stamps);
        return { allowed: false, remaining: 0, retryAfterMs: stamps[0] + windowMs - t };
      }

      stamps.push(t);
      log.set(key, stamps);
      return { allowed: true, remaining: limit - stamps.length, retryAfterMs: 0 };
    },
  };
}
