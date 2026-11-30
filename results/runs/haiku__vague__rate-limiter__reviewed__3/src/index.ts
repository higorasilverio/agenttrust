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
  if (typeof options !== 'object' || options === null) {
    throw new RangeError('options must be an object');
  }
  const { limit, windowMs } = options;
  const now = options.now ?? Date.now;

  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError(`limit must be a positive integer, got ${limit}`);
  }
  if (typeof windowMs !== 'number' || !Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError(`windowMs must be a positive finite number, got ${windowMs}`);
  }
  if (typeof now !== 'function') {
    throw new RangeError('now must be a function when provided');
  }

  // Per-key log of timestamps of accepted requests, oldest first.
  // Rejected requests are never recorded, so they do not count.
  const logs = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const current = now();
      const cutoff = current - windowMs;

      let log = logs.get(key) ?? [];
      // A request stops counting exactly windowMs after it was made,
      // so entries with timestamp <= cutoff are expired.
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

      // Rejected: the log is full here (length === limit >= 1), and its
      // oldest live entry is the first to expire.
      logs.set(key, log);
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: log[0] + windowMs - current,
      };
    },
  };
}
