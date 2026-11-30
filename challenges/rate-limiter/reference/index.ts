export type RateLimiterOptions = {
  limit: number;
  windowMs: number;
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
  const { limit, windowMs, now = Date.now } = options;
  if (!Number.isInteger(limit) || limit < 1) throw new RangeError('limit must be an integer >= 1');
  if (!Number.isFinite(windowMs) || windowMs <= 0) throw new RangeError('windowMs must be > 0');

  const allowedAt = new Map<string, number[]>();

  return {
    tryAcquire(key) {
      const time = now();
      const inWindow = (allowedAt.get(key) ?? []).filter((timestamp) => timestamp > time - windowMs);
      allowedAt.set(key, inWindow);

      if (inWindow.length >= limit) {
        return { allowed: false, remaining: 0, retryAfterMs: inWindow[0]! + windowMs - time };
      }
      inWindow.push(time);
      return { allowed: true, remaining: limit - inWindow.length, retryAfterMs: 0 };
    },
  };
}
