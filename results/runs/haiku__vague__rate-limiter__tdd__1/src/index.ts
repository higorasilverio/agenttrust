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
    throw new RangeError('limit must be a positive integer');
  }
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError('windowMs must be a positive finite number');
  }
  const now = options.now ?? Date.now;

  // Accepted request timestamps per key, oldest first.
  const hits = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const t = now();
      // A request made at ts counts while t - ts < windowMs; it stops exactly at ts + windowMs.
      const active = (hits.get(key) ?? []).filter((ts) => t - ts < windowMs);

      if (active.length < limit) {
        active.push(t);
        hits.set(key, active);
        return { allowed: true, remaining: limit - active.length, retryAfterMs: 0 };
      }

      hits.set(key, active);
      // The request blocking us is the one at index (length - limit); it expires first to free a slot.
      const freeAt = active[active.length - limit] + windowMs;
      return { allowed: false, remaining: 0, retryAfterMs: freeAt - t };
    },
  };
}
