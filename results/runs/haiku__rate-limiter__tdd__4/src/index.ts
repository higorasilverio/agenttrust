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
  const clock = options.now ?? Date.now;
  const hits = new Map<string, number[]>();
  let last = -Infinity;

  return {
    tryAcquire(key: string): Decision {
      const t = Math.max(clock(), last);
      last = t;
      // Keep only allowed requests whose timestamp is inside (t - windowMs, t].
      const stamps = (hits.get(key) ?? []).filter((ts) => ts > t - windowMs);
      hits.set(key, stamps);

      if (stamps.length >= limit) {
        // Timestamps are appended in order, so stamps[0] is the oldest counted request.
        return { allowed: false, remaining: 0, retryAfterMs: stamps[0] + windowMs - t };
      }
      stamps.push(t);
      return { allowed: true, remaining: limit - stamps.length, retryAfterMs: 0 };
    },
  };
}
