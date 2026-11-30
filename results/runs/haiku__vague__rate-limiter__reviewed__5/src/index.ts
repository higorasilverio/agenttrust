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
    throw new RangeError('now must be a function returning a number');
  }

  // Per key: timestamps (ms) of accepted requests, oldest first.
  // Rejected requests are never stored, so they do not count against the limit.
  const hits = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const current = now();
      const log = hits.get(key) ?? [];

      // Sliding window: a request counts while (current - t) < windowMs.
      // It stops counting exactly windowMs after it was made.
      let start = 0;
      while (start < log.length && current - log[start] >= windowMs) {
        start++;
      }
      if (start > 0) {
        log.splice(0, start);
      }

      if (log.length < limit) {
        log.push(current);
        hits.set(key, log);
        return {
          allowed: true,
          remaining: limit - log.length,
          retryAfterMs: 0,
        };
      }

      // Rejected: the log is full (length >= limit >= 1), so it is non-empty.
      // The earliest counted request is the first to expire.
      hits.set(key, log);
      const retryAfterMs = log[0] + windowMs - current;
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs,
      };
    },
  };
}
