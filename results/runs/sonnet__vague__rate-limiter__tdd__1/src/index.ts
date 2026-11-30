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
      const current = now();
      const list = hits.get(key) ?? [];
      hits.set(key, list);
      // Timestamps are in ascending order; drop those at least windowMs old.
      let expired = 0;
      while (expired < list.length && list[expired] <= current - windowMs) expired++;
      if (expired > 0) list.splice(0, expired);
      if (list.length >= limit) {
        return { allowed: false, remaining: 0, retryAfterMs: list[0] + windowMs - current };
      }
      list.push(current);
      return { allowed: true, remaining: limit - list.length, retryAfterMs: 0 };
    },
  };
}
