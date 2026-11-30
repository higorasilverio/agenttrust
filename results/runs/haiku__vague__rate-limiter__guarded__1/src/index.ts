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

  if (typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1) {
    throw new RangeError(`limit must be a positive integer, got ${String(limit)}`);
  }
  if (typeof windowMs !== 'number' || !Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError(`windowMs must be a positive finite number, got ${String(windowMs)}`);
  }
  if (options.now !== undefined && typeof options.now !== 'function') {
    throw new RangeError('now must be a function when provided');
  }

  const now = options.now ?? Date.now;
  // Per key: timestamps of accepted requests still inside the window, oldest first.
  const log = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const current = now();
      const timestamps = (log.get(key) ?? []).filter((t) => current - t < windowMs);

      if (timestamps.length >= limit) {
        log.set(key, timestamps);
        return {
          allowed: false,
          remaining: 0,
          retryAfterMs: timestamps[0] + windowMs - current,
        };
      }

      timestamps.push(current);
      log.set(key, timestamps);
      return {
        allowed: true,
        remaining: limit - timestamps.length,
        retryAfterMs: 0,
      };
    },
  };
}
