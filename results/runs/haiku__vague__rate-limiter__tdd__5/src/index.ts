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

  if (!Number.isInteger(limit) || limit <= 0) {
    throw new RangeError('limit must be a positive integer');
  }
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError('windowMs must be a positive finite number');
  }

  // Per key: timestamps (ms) of allowed requests still inside the window, oldest first.
  const hits = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const current = now();
      const timestamps = (hits.get(key) ?? []).filter((t) => current - t < windowMs);

      if (timestamps.length < limit) {
        timestamps.push(current);
        hits.set(key, timestamps);
        return { allowed: true, remaining: limit - timestamps.length, retryAfterMs: 0 };
      }

      hits.set(key, timestamps);
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: timestamps[0] + windowMs - current,
      };
    },
  };
}
