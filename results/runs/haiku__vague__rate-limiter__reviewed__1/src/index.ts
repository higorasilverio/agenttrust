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
    throw new RangeError('options must be an object with limit and windowMs');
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
    throw new RangeError('now must be a function returning milliseconds');
  }

  // Sliding log: per key, timestamps of accepted requests, oldest first.
  const logs = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const t = now();
      const log = logs.get(key) ?? [];

      // A request stops counting exactly windowMs after it was made.
      // Keep only entries with t + windowMs > current time.
      let start = 0;
      while (start < log.length && log[start] + windowMs <= t) {
        start++;
      }
      if (start > 0) {
        log.splice(0, start);
      }

      if (log.length < limit) {
        log.push(t);
        logs.set(key, log);
        return {
          allowed: true,
          remaining: limit - log.length,
          retryAfterMs: 0,
        };
      }

      // Rejected requests are not recorded. The caller may retry once the
      // oldest accepted request leaves the window.
      logs.set(key, log);
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: log[0] + windowMs - t,
      };
    },
  };
}
