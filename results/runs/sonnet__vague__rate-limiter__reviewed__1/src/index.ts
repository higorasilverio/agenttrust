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
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new RangeError('windowMs must be a positive finite number');
  }
  if (typeof now !== 'function') {
    throw new RangeError('now must be a function');
  }

  const hits = new Map<string, number[]>();

  return {
    tryAcquire(key: string): Decision {
      const t = now();
      const cutoff = t - windowMs;
      let arr = hits.get(key);
      if (arr) {
        // A request stops counting exactly windowMs after it was made.
        let i = 0;
        while (i < arr.length && arr[i] <= cutoff) i++;
        if (i > 0) arr.splice(0, i);
        if (arr.length === 0) {
          hits.delete(key);
          arr = undefined;
        }
      }
      const count = arr ? arr.length : 0;
      if (arr && count >= limit) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterMs: Math.max(0, arr[0] + windowMs - t),
        };
      }
      if (!arr) {
        arr = [];
        hits.set(key, arr);
      }
      arr.push(t);
      return { allowed: true, remaining: limit - count - 1, retryAfterMs: 0 };
    },
  };
}
