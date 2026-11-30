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
  const clock = options.now ?? (() => Date.now());

  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError(`limit must be a positive integer, got ${limit}`);
  }
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError(`windowMs must be a positive finite number, got ${windowMs}`);
  }

  // Per key: timestamps of accepted requests, oldest first.
  const accepted = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const now = clock();
      const log = (accepted.get(key) ?? []).filter((ts) => ts + windowMs > now);

      if (log.length >= limit) {
        // Rejected requests are not recorded. The oldest accepted request
        // leaves the window at log[0] + windowMs.
        accepted.set(key, log);
        return { allowed: false, remaining: 0, retryAfterMs: log[0] + windowMs - now };
      }

      log.push(now);
      accepted.set(key, log);
      return { allowed: true, remaining: limit - log.length, retryAfterMs: 0 };
    },
  };
}
