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
  let last = -Infinity;
  const hits = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      // Time never goes backwards: clamp to the latest time seen.
      last = Math.max(last, clock());
      const t = last;
      const list = hits.get(key) ?? [];
      while (list.length > 0 && list[0] <= t - windowMs) list.shift();
      hits.set(key, list);
      if (list.length < limit) {
        list.push(t);
        return { allowed: true, remaining: limit - list.length, retryAfterMs: 0 };
      }
      return { allowed: false, remaining: 0, retryAfterMs: list[0] + windowMs - t };
    },
  };
}
