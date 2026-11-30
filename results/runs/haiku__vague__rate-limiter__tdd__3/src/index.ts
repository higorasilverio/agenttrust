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
  // Per-key log of accepted request timestamps (sliding window log).
  const logs = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const t = now();
      const log = (logs.get(key) ?? []).filter((ts) => t - ts < windowMs);
      logs.set(key, log);

      if (log.length < limit) {
        log.push(t);
        return { allowed: true, remaining: limit - log.length, retryAfterMs: 0 };
      }
      return { allowed: false, remaining: 0, retryAfterMs: log[0] + windowMs - t };
    },
  };
}
