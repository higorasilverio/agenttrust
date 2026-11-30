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
  if (typeof now !== 'function') {
    throw new RangeError('now must be a function returning milliseconds');
  }

  // Sliding log: per key, the timestamps of accepted requests, oldest first.
  // Rejected requests are never recorded, so they do not count against the limit.
  const logs = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const current = now();
      let log = logs.get(key);
      if (log === undefined) {
        log = [];
        logs.set(key, log);
      }

      // A request stops counting exactly windowMs after it was made:
      // it is live while current < t + windowMs.
      let expired = 0;
      while (expired < log.length && current - log[expired] >= windowMs) {
        expired++;
      }
      if (expired > 0) {
        log.splice(0, expired);
      }

      if (log.length < limit) {
        log.push(current);
        return {
          allowed: true,
          remaining: limit - log.length,
          retryAfterMs: 0,
        };
      }

      // Rejected: wait until the oldest live request expires.
      const retryAfterMs = log[0] + windowMs - current;
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs,
      };
    },
  };
}
