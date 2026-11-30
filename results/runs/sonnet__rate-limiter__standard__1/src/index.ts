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
  const clock = options.now ?? Date.now;
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError('limit must be an integer >= 1');
  }
  if (!Number.isFinite(windowMs) || !(windowMs > 0)) {
    throw new RangeError('windowMs must be finite and > 0');
  }

  const hits = new Map<string, number[]>();
  let last = -Infinity;

  return {
    tryAcquire(key: string): Decision {
      // Time never goes backwards: clamp to the latest seen value.
      const raw = clock();
      if (raw > last) last = raw;
      const t = last;

      let list = hits.get(key);
      if (list) {
        let drop = 0;
        while (drop < list.length && list[drop] <= t - windowMs) drop++;
        if (drop) list.splice(0, drop);
      } else {
        list = [];
        hits.set(key, list);
      }

      if (list.length < limit) {
        list.push(t);
        return { allowed: true, remaining: limit - list.length, retryAfterMs: 0 };
      }
      return {
        allowed: false,
        remaining: 0,
        retryAfterMs: list[0] + windowMs - t,
      };
    },
  };
}
