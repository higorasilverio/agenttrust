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
  const now = options.now ?? Date.now;
  const byKey = new Map<string, number[]>();
  let lastTime = -Infinity;
  return {
    tryAcquire(key) {
      const t = (lastTime = Math.max(lastTime, now()));
      let hits = byKey.get(key);
      if (!hits) byKey.set(key, (hits = []));
      while (hits.length > 0 && hits[0] <= t - windowMs) hits.shift();
      if (hits.length < limit) {
        hits.push(t);
        return { allowed: true, remaining: limit - hits.length, retryAfterMs: 0 };
      }
      return { allowed: false, remaining: 0, retryAfterMs: hits[0] + windowMs - t };
    },
  };
}
