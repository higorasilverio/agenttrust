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
  if (options === null || typeof options !== 'object') {
    throw new RangeError('options must be an object');
  }
  const { limit, windowMs } = options;
  const now = options.now ?? Date.now;
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError('limit must be a positive integer');
  }
  if (typeof windowMs !== 'number' || !Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError('windowMs must be a positive finite number');
  }
  if (typeof now !== 'function') {
    throw new RangeError('now must be a function');
  }

  // Accepted request timestamps per key, oldest first.
  const hits = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const t = now();
      let list = hits.get(key);
      if (list) {
        // A request stops counting exactly windowMs after it was made.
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
      }
      if (list.length >= limit) {
        return { allowed: false, remaining: 0, retryAfterMs: Math.max(0, list[0] + windowMs - t) };
      }
      list.push(t);
      hits.set(key, list);
      return { allowed: true, remaining: limit - list.length, retryAfterMs: 0 };
    },
  };
}
