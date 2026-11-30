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
  const { limit, windowMs, now = Date.now } = options;
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError('limit must be a positive integer');
  }
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError('windowMs must be a positive finite number');
  }
  const log = new Map<string, number[]>();
  return {
    tryAcquire(key: string): Decision {
      const t = now();
      const stamps = (log.get(key) ?? []).filter((s) => s > t - windowMs);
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
