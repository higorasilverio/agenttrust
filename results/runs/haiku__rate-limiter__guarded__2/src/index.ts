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

  // Allowed request timestamps per key, oldest first.
  const log = new Map<string, number[]>();
  // Highest time seen so far; keeps time from going backwards.
  let lastTime = -Infinity;

  function currentTime(): number {
    const raw = readClock();
    if (raw > lastTime) lastTime = raw;
    return lastTime;
  }

  return {
    tryAcquire(key: string): Decision {
      const t = currentTime();
      const windowStart = t - windowMs; // exclusive

      let stamps = log.get(key) ?? [];
      // Drop timestamps that are no longer inside (windowStart, t].
      let firstLive = 0;
      while (firstLive < stamps.length && stamps[firstLive] <= windowStart) {
        firstLive++;
      }
      if (firstLive > 0) stamps = stamps.slice(firstLive);

      if (stamps.length < limit) {
        stamps.push(t);
        log.set(key, stamps);
        return { allowed: true, remaining: limit - stamps.length, retryAfterMs: 0 };
      }

      // Rejected: nothing is recorded. The oldest counted request leaves the window at oldest + windowMs.
      // stamps is non-empty here because limit >= 1.
      log.set(key, stamps);
      const oldest = stamps[0];
      return { allowed: false, remaining: 0, retryAfterMs: oldest + windowMs - t };
    },
  };
}
