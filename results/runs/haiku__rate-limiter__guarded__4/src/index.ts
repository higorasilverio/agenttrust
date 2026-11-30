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

  const clock = options.now ?? Date.now;

  // Allowed-request timestamps per key, oldest first.
  const allowedAt = new Map<string, number[]>();
  // Latest time seen; used to keep time from going backwards.
  let lastTime = -Infinity;

  function readTime(): number {
    const t = clock();
    if (t > lastTime) lastTime = t;
    return lastTime;
  }

  return {
    tryAcquire(key: string): Decision {
      const t = readTime();
      const windowStart = t - windowMs; // exclusive

      let stamps = allowedAt.get(key);
      if (stamps === undefined) {
        stamps = [];
        allowedAt.set(key, stamps);
      }

      // Drop timestamps that are no longer inside (t - windowMs, t].
      let first = 0;
      while (first < stamps.length && stamps[first] <= windowStart) first++;
      if (first > 0) stamps.splice(0, first);

      if (stamps.length < limit) {
        stamps.push(t);
        return { allowed: true, remaining: limit - stamps.length, retryAfterMs: 0 };
      }

      // Rejected: the oldest counted request is stamps[0]; it leaves the window
      // at stamps[0] + windowMs.
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: stamps[0] + windowMs - t,
      };
    },
  };
}
