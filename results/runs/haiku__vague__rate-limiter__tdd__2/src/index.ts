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
  const { limit, windowMs, now = Date.now } = options;

  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError('limit must be a positive integer');
  }
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError('windowMs must be a positive finite number');
  }

  // Sliding log: per key, the timestamps of allowed requests still inside the window.
  // Rejected requests are never recorded, so they do not count against the limit.
  const logs = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const t = now();
      const cutoff = t - windowMs;

      // A request counts while t - ts < windowMs, so drop entries with ts <= cutoff.
      const log = (logs.get(key) ?? []).filter((ts) => ts > cutoff);

      if (log.length < limit) {
        log.push(t);
        logs.set(key, log);
        return { allowed: true, remaining: limit - log.length, retryAfterMs: 0 };
      }

      logs.set(key, log);
      // The oldest entry leaves the window at log[0] + windowMs; that frees a slot.
      return { allowed: false, remaining: 0, retryAfterMs: log[0] + windowMs - t };
    },
  };
}
