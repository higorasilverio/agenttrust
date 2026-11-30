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
  const clock = options.now ?? Date.now;

  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError('limit must be an integer greater than or equal to 1');
  }
  if (!Number.isFinite(windowMs) || !(windowMs > 0)) {
    throw new RangeError('windowMs must be a finite number greater than 0');
  }

  /** Timestamps of allowed requests per key, oldest first. */
  const hits = new Map<string, number[]>();
  /** Latest time seen; guards against a clock that goes backwards. */
  let lastNow = -Infinity;

  function readTime(): number {
    const t = Math.max(clock(), lastNow);
    lastNow = t;
    return t;
  }

  return {
    tryAcquire(key: string): Decision {
      const t = readTime();
      const windowStart = t - windowMs; // exclusive
      const entries = (hits.get(key) ?? []).filter((ts) => ts > windowStart);

      if (entries.length < limit) {
        entries.push(t);
        hits.set(key, entries);
        return { allowed: true, remaining: limit - entries.length, retryAfterMs: 0 };
      }

      // Rejected: the request is not recorded. The oldest counted request
      // leaves the window at oldest + windowMs (window start is exclusive).
      hits.set(key, entries);
      const oldest = entries[0];
      return { allowed: false, remaining: 0, retryAfterMs: oldest + windowMs - t };
    },
  };
}
