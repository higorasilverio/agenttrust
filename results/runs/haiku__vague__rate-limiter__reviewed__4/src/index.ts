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
    throw new RangeError(`limit must be a positive integer, got ${limit}`);
  }
  if (typeof windowMs !== 'number' || !Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError(`windowMs must be a positive finite number, got ${windowMs}`);
  }
  if (typeof now !== 'function') {
    throw new RangeError('now must be a function returning a number');
  }

  // Per-key log of timestamps of accepted requests, oldest first.
  // A request made at time t counts until (but not including) t + windowMs.
  const logs = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const current = now();
      let log = logs.get(key);
      if (log) {
        // Drop entries that have stopped counting: t + windowMs <= current.
        const cutoff = current - windowMs;
        let i = 0;
        while (i < log.length && log[i] <= cutoff) i++;
        if (i > 0) log.splice(0, i);
        if (log.length === 0) {
          logs.delete(key);
          log = undefined;
        }
      }

      const count = log ? log.length : 0;
      if (count < limit) {
        if (!log) {
          log = [];
          logs.set(key, log);
        }
        log.push(current);
        return { allowed: true, remaining: limit - count - 1, retryAfterMs: 0 };
      }

      // Rejected requests are not recorded. The earliest accepted request
      // expires first; wait until it stops counting.
      const retryAfterMs = log![0] + windowMs - current;
      return { allowed: false, remaining: 0, retryAfterMs };
    },
  };
}
