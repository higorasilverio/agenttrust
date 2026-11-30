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

  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError(`limit must be a positive integer, got ${limit}`);
  }
  if (typeof windowMs !== 'number' || !Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError(`windowMs must be a positive finite number, got ${windowMs}`);
  }

  const now = options.now ?? (() => Date.now());

  // Per key: timestamps (ms) of accepted requests that still count toward the limit.
  const accepted = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const current = now();
      let stamps = accepted.get(key) ?? [];

      // A request stops counting exactly windowMs after it was made.
      let expired = 0;
      while (expired < stamps.length && current - stamps[expired] >= windowMs) {
        expired++;
      }
      if (expired > 0) {
        stamps = stamps.slice(expired);
      }

      if (stamps.length < limit) {
        stamps.push(current);
        accepted.set(key, stamps);
        return { allowed: true, remaining: limit - stamps.length, retryAfterMs: 0 };
      }

      // Rejected requests are not recorded. The caller can retry once the
      // oldest counted request expires.
      accepted.set(key, stamps);
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: stamps[0] + windowMs - current,
      };
    },
  };
}
