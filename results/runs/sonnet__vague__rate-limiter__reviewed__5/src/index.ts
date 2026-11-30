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
  const limit = options?.limit;
  const windowMs = options?.windowMs;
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

  // Timestamps of accepted requests per key, ascending.
  const hits = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const t = now();
      let list = hits.get(key);
      if (list) {
        // A request stops counting exactly windowMs after it was made.
        let drop = 0;
        while (drop < list.length && list[drop] <= t - windowMs) drop++;
        if (drop > 0) list = list.slice(drop);
        if (list.length === 0) {
          hits.delete(key);
          list = undefined;
        } else {
          hits.set(key, list);
        }
      }
      const count = list ? list.length : 0;
      if (list && count >= limit) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterMs: Math.max(0, list[0] + windowMs - t),
        };
      }
      if (list) list.push(t);
      else hits.set(key, [t]);
      return { allowed: true, remaining: limit - count - 1, retryAfterMs: 0 };
    },
  };
}
