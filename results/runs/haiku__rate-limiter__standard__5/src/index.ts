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
    throw new RangeError(`windowMs must be finite and > 0, got ${windowMs}`);
  }

  const clock = options.now ?? (() => Date.now());

  // Allowed-request timestamps per key, oldest first.
  const hits = new Map<string, number[]>();
  let lastNow = -Infinity;

  function readTime(): number {
    // Time never goes backwards: clamp to the latest value seen.
    const t = clock();
    if (t > lastNow) lastNow = t;
    return lastNow;
  }

  return {
    tryAcquire(key: string): Decision {
      const t = readTime();
      let stamps = hits.get(key);
      if (stamps === undefined) {
        stamps = [];
        hits.set(key, stamps);
      }

      // Keep only timestamps inside (t - windowMs, t]: drop those with t - ts >= windowMs.
      let firstKept = 0;
      while (firstKept < stamps.length && t - stamps[firstKept] >= windowMs) {
        firstKept++;
      }
      if (firstKept > 0) stamps.splice(0, firstKept);

      if (stamps.length < limit) {
        stamps.push(t);
        return {
          allowed: true,
          remaining: limit - stamps.length,
          retryAfterMs: 0,
        };
      }

      // Rejected: the oldest counted request leaves the window at oldest + windowMs.
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: stamps[0] + windowMs - t,
      };
    },
  };
}
