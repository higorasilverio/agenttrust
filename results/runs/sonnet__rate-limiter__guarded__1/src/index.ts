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
  if (!Number.isFinite(windowMs) || !(windowMs > 0)) {
    throw new RangeError('windowMs must be finite and > 0');
  }
  const clock = options.now ?? Date.now;
  let last = -Infinity;
  const hits = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const raw = clock();
      // Time never goes backwards.
      const t = raw > last ? raw : last;
      last = t;

      const all = hits.get(key) ?? [];
      // Window is (t - windowMs, t]: drop entries at or before t - windowMs.
      let i = 0;
      while (i < all.length && all[i] <= t - windowMs) i++;
      const list = i > 0 ? all.slice(i) : all;

      if (list.length < limit) {
        list.push(t);
        hits.set(key, list);
        return { allowed: true, remaining: limit - list.length, retryAfterMs: 0 };
      }
      hits.set(key, list);
      return { allowed: false, remaining: 0, retryAfterMs: list[0] + windowMs - t };
    },
  };
}
