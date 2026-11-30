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
  const clock = options.now ?? (() => Date.now());

  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError('limit must be an integer >= 1');
  }
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError('windowMs must be a finite number > 0');
  }

  // Allowed-request timestamps per key, ascending. Never longer than `limit`.
  const hits = new Map<string, number[]>();
  // Latest time seen; keeps the clock from going backwards.
  let latest = -Infinity;

  return {
    tryAcquire(key: string): Decision {
      const t = Math.max(clock(), latest);
      latest = t;

      // Window is (t - windowMs, t]: a timestamp at exactly t - windowMs has expired.
      const cutoff = t - windowMs;
      const stamps = (hits.get(key) ?? []).filter((ts) => ts > cutoff);

      if (stamps.length < limit) {
        stamps.push(t);
        hits.set(key, stamps);
        return { allowed: true, remaining: limit - stamps.length, retryAfterMs: 0 };
      }

      hits.set(key, stamps);
      return { allowed: false, remaining: 0, retryAfterMs: stamps[0] + windowMs - t };
    },
  };
}
