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
  const now = options.now ?? Date.now;
  const hits = new Map<string, number[]>();
  let last = -Infinity; // time never goes backwards

  return {
    tryAcquire(key: string): Decision {
      const t = Math.max(now(), last);
      last = t;
      // window is (t - windowMs, t]: start is exclusive
      const inWindow = (hits.get(key) ?? []).filter((ts) => ts > t - windowMs);
      // rejected requests are not recorded, so they use no slot
      const allowed = inWindow.length < limit;
      if (allowed) inWindow.push(t);
      hits.set(key, inWindow);
      const remaining = allowed ? limit - inWindow.length : 0;
      const retryAfterMs = allowed ? 0 : inWindow[0] + windowMs - t;
      return { allowed, remaining, retryAfterMs };
    },
  };
}
