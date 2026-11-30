// Plausible but wrong: a fixed window counter. It allows a double burst
// at the window edge, and it does not validate the options.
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
  const windows = new Map<string, { start: number; count: number }>();

  return {
    tryAcquire(key) {
      const time = now();
      let window = windows.get(key);
      if (!window || time - window.start >= windowMs) {
        window = { start: time, count: 0 };
        windows.set(key, window);
      }
      if (window.count >= limit) {
        return { allowed: false, remaining: 0, retryAfterMs: window.start + windowMs - time };
      }
      window.count++;
      return { allowed: true, remaining: limit - window.count, retryAfterMs: 0 };
    },
  };
}
