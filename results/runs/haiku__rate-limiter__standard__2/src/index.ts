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
    throw new RangeError(`limit must be an integer >= 1, got ${limit}`);
  }
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError(`windowMs must be a finite number > 0, got ${windowMs}`);
  }

  const clock = options.now ?? (() => Date.now());

  // Allowed-request timestamps per key, oldest first. Never longer than `limit`.
  const allowedAt = new Map<string, number[]>();
  let lastNow = -Infinity;

  return {
    tryAcquire(key: string): Decision {
      // Time never goes backwards: clamp to the latest time seen.
      lastNow = Math.max(lastNow, clock());
      const t = lastNow;

      const windowStart = t - windowMs; // exclusive
      const stamps = (allowedAt.get(key) ?? []).filter((ts) => ts > windowStart);

      if (stamps.length < limit) {
        stamps.push(t);
        allowedAt.set(key, stamps);
        return {
          allowed: true,
          remaining: limit - stamps.length,
          retryAfterMs: 0,
        };
      }

      allowedAt.set(key, stamps);
      // stamps.length === limit >= 1, so stamps[0] is the oldest counted request.
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: stamps[0] + windowMs - t,
      };
    },
  };
}
