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
    throw new RangeError('windowMs must be a finite number > 0');
  }
  const clock = options.now ?? Date.now;
  const hits = new Map<string, number[]>();
  let last = -Infinity;

  return {
    tryAcquire(key: string): Decision {
      // Time never goes backwards: clamp to the latest value seen.
      const t = Math.max(last, clock());
      last = t;
      const list = hits.get(key) ?? [];
      // Window is (t - windowMs, t]: drop timestamps <= t - windowMs.
      let drop = 0;
      while (drop < list.length && list[drop] <= t - windowMs) drop++;
      if (drop > 0) list.splice(0, drop);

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
