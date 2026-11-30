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

  const readClock = options.now ?? (() => Date.now());
  const allowedAt = new Map<string, number[]>();
  let lastTime = -Infinity;

  return {
    tryAcquire(key: string): Decision {
      // Time never goes backwards: clamp to the latest time seen.
      lastTime = Math.max(lastTime, readClock());
      const t = lastTime;

      // Window is (t - windowMs, t]: drop timestamps at or before t - windowMs.
      const kept = (allowedAt.get(key) ?? []).filter((ts) => ts > t - windowMs);

      if (kept.length < limit) {
        kept.push(t);
        allowedAt.set(key, kept);
        return { allowed: true, remaining: limit - kept.length, retryAfterMs: 0 };
      }

      allowedAt.set(key, kept);
      return { allowed: false, remaining: 0, retryAfterMs: kept[0] + windowMs - t };
    },
  };
}
