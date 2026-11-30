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
  const { limit, windowMs } = options ?? ({} as RateLimiterOptions);
  const now = options?.now ?? Date.now;
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError('limit must be a positive integer');
  }
  if (typeof windowMs !== 'number' || !Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError('windowMs must be a positive finite number');
  }
  if (typeof now !== 'function') {
    throw new RangeError('now must be a function');
  }

  const hits = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const t = now();
      let list = hits.get(key);
      if (!list) {
        list = [];
        hits.set(key, list);
      }
      // A request stops counting exactly windowMs after it was made.
      let drop = 0;
      while (drop < list.length && list[drop] <= t - windowMs) drop++;
      if (drop > 0) list.splice(0, drop);

      if (list.length >= limit) {
        return { allowed: false, remaining: 0, retryAfterMs: list[0] + windowMs - t };
      }
      list.push(t);
      return { allowed: true, remaining: limit - list.length, retryAfterMs: 0 };
    },
  };
}
