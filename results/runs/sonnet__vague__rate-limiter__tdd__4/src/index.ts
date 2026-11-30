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
    tryAcquire(key) {
      const t = now();
      const list = (hits.get(key) ?? []).filter((h) => h > t - windowMs);
      if (list.length >= limit) {
        hits.set(key, list);
        return { allowed: false, remaining: 0, retryAfterMs: list[0] + windowMs - t };
      }
      hits.set(key, list);
      list.push(t);
      return { allowed: true, remaining: limit - list.length, retryAfterMs: 0 };
    },
  };
}
