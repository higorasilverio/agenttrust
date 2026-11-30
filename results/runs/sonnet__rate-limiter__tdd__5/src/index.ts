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
  let last = -Infinity;
  const hits = new Map<string, number[]>();
  return {
    tryAcquire(key) {
      const t = (last = Math.max(last, now()));
      const list = hits.get(key) ?? [];
      hits.set(key, list);
      while (list.length > 0 && list[0] <= t - windowMs) list.shift();
      if (list.length >= limit) {
        return { allowed: false, remaining: 0, retryAfterMs: list[0] + windowMs - t };
      }
      list.push(t);
      return { allowed: true, remaining: limit - list.length, retryAfterMs: 0 };
    },
  };
}
