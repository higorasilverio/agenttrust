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
    throw new RangeError(`limit must be an integer >= 1, got ${limit}`);
  }
  if (!Number.isFinite(windowMs) || !(windowMs > 0)) {
    throw new RangeError(`windowMs must be a finite number > 0, got ${windowMs}`);
  }

  const readClock = options.now ?? Date.now;

  // Latest time seen. Used to guarantee the clock never goes backwards,
  // even if the injected `now` does.
  let lastNow = -Infinity;

  // Timestamps of allowed requests per key, in ascending order.
  const allowedAt = new Map<string, number[]>();

  function currentTime(): number {
    const t = readClock();
    if (t > lastNow) lastNow = t;
    return lastNow;
  }

  return {
    tryAcquire(key: string): Decision {
      const t = currentTime();
      const windowStart = t - windowMs; // exclusive lower bound

      let stamps = allowedAt.get(key) ?? [];

      // Drop requests whose timestamp is <= windowStart (outside the window).
      let firstInWindow = 0;
      while (firstInWindow < stamps.length && stamps[firstInWindow] <= windowStart) {
        firstInWindow++;
      }
      if (firstInWindow > 0) {
        stamps = stamps.slice(firstInWindow);
      }

      if (stamps.length < limit) {
        stamps.push(t);
        allowedAt.set(key, stamps);
        return {
          allowed: true,
          remaining: limit - stamps.length,
          retryAfterMs: 0,
        };
      }

      // Rejected: the window is full. Rejected requests are not recorded.
      allowedAt.set(key, stamps);
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: stamps[0] + windowMs - t,
      };
    },
  };
}
