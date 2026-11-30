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

  // Timestamps of accepted requests per key, in ascending order.
  const hits = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const t = now();
      let list = hits.get(key);
      if (list) {
        // A request made at s stops counting at s + windowMs.
        let i = 0;
        while (i < list.length && list[i] <= t - windowMs) i++;
        if (i > 0) list.splice(0, i);
        if (list.length === 0) {
          hits.delete(key);
          list = undefined;
        }
      }
      if (!list) {
        list = [];
        hits.set(key, list);
      }
      if (list.length >= limit) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterMs: Math.max(0, list[0] + windowMs - t),
        };
      }
      list.push(t);
      return { allowed: true, remaining: limit - list.length, retryAfterMs: 0 };
    },
  };
}
