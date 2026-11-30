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
    throw new RangeError('now must be a function');
  }

  // Per key: timestamps (ms) of accepted requests still inside the window, oldest first.
  const logs = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const t = now();
      let log = logs.get(key);
      if (log === undefined) {
        log = [];
        logs.set(key, log);
      }

      // A request stops counting exactly windowMs after it was made:
      // it still counts while t - ts < windowMs.
      let expired = 0;
      while (expired < log.length && t - log[expired] >= windowMs) {
        expired++;
      }
      if (expired > 0) {
        log.splice(0, expired);
      }

      if (log.length < limit) {
        log.push(t);
        return {
          allowed: true,
          remaining: limit - log.length,
          retryAfterMs: 0,
        };
      }

      // Rejected requests are not recorded. The caller can retry once the
      // oldest accepted request leaves the window.
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: log[0] + windowMs - t,
      };
    },
  };
}
