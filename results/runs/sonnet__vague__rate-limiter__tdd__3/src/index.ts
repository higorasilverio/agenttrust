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
    throw new RangeError('limit must be a positive integer');
  }
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError('windowMs must be a positive finite number');
  }
  const now = options.now ?? Date.now;
  const hits = new Map<string, number[]>();
  return {
    tryAcquire(key: string): Decision {
      const t = now();
      let times = hits.get(key);
      if (!times) {
        times = [];
        hits.set(key, times);
      }
      while (times.length > 0 && times[0] <= t - windowMs) times.shift();
      if (times.length >= limit) {
        return { allowed: false, remaining: 0, retryAfterMs: times[0] + windowMs - t };
      }
      times.push(t);
      return { allowed: true, remaining: limit - times.length, retryAfterMs: 0 };
    },
  };
}
