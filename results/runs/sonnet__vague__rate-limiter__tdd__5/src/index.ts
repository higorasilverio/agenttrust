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
  const logs = new Map<string, number[]>();
  return {
    tryAcquire(key) {
      const t = now();
      const log = logs.get(key) ?? [];
      // A request stops counting exactly windowMs after it was made.
      let start = 0;
      while (start < log.length && log[start] <= t - windowMs) start++;
      if (start > 0) log.splice(0, start);
      if (log.length >= limit) {
        logs.set(key, log);
        return { allowed: false, remaining: 0, retryAfterMs: log[0] + windowMs - t };
      }
      log.push(t);
      logs.set(key, log);
      return { allowed: true, remaining: limit - log.length, retryAfterMs: 0 };
    },
  };
}
