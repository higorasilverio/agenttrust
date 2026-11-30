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
  const now = options.now ?? Date.now;

  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError(`limit must be a positive integer, got ${limit}`);
  }
  if (typeof windowMs !== 'number' || !Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError(`windowMs must be a positive finite number, got ${windowMs}`);
  }

  // Sliding log: per key, the timestamps of accepted requests, oldest first.
  const logs = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const current = now();
      let log = logs.get(key) ?? [];

      // A request stops counting exactly windowMs after it was made,
      // so keep only entries with current - t < windowMs.
      const cutoff = current - windowMs;
      let firstLive = 0;
      while (firstLive < log.length && log[firstLive] <= cutoff) {
        firstLive++;
      }
      if (firstLive > 0) {
        log = log.slice(firstLive);
      }

      if (log.length < limit) {
        log.push(current);
        logs.set(key, log);
        return {
          allowed: true,
          remaining: limit - log.length,
          retryAfterMs: 0,
        };
      }

      // Rejected requests are not recorded. The window is full, so the
      // oldest accepted request must expire before another one is allowed.
      logs.set(key, log);
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: log[0] + windowMs - current,
      };
    },
  };
}
