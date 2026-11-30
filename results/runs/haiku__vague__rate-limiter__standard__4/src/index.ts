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

  // Sliding log: per key, the timestamps of allowed requests still inside the window.
  // Rejected requests are never recorded, so they do not count against the limit.
  const logs = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const current = now();
      // A request stops counting exactly windowMs after it was made,
      // so it still counts only while current - t < windowMs.
      const cutoff = current - windowMs;
      let log = logs.get(key) ?? [];
      let start = 0;
      while (start < log.length && log[start] <= cutoff) {
        start++;
      }
      if (start > 0) {
        log = log.slice(start);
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

      // Rejected: the oldest counted request frees a slot at oldest + windowMs.
      logs.set(key, log);
      const retryAfterMs = Math.max(0, log[0] + windowMs - current);
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs,
      };
    },
  };
}
