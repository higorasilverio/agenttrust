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
    throw new RangeError('windowMs must be finite and > 0');
  }
  const now = options.now ?? Date.now;
  const log = new Map<string, number[]>();
  let lastTime = -Infinity;
  return {
    tryAcquire(key: string): Decision {
      lastTime = Math.max(lastTime, now());
      const t = lastTime;
      const stamps = log.get(key) ?? [];
      log.set(key, stamps);
      while (stamps.length > 0 && stamps[0] <= t - windowMs) stamps.shift();
      if (stamps.length < limit) {
        stamps.push(t);
        return { allowed: true, remaining: limit - stamps.length, retryAfterMs: 0 };
      }
      return { allowed: false, remaining: 0, retryAfterMs: stamps[0] + windowMs - t };
    },
  };
}
