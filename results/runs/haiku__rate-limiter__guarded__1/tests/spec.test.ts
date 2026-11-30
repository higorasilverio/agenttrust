import { describe, expect, test, vi } from 'vitest';
import { createRateLimiter } from '../src/index';

function clock(start = 0) {
  let time = start;
  return {
    now: () => time,
    set: (value: number) => {
      time = value;
    },
  };
}

describe('SPEC rule 1: sliding window admits up to limit within (t - windowMs, t]', () => {
  test('rule 1: admits exactly `limit` requests inside one window, rejects the next', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(100);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(200);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(300);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('rule 1: is a true sliding window, not a fixed window (no double burst at the edge)', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(900);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    // Fixed window would reset at t=1000; sliding window still holds both hits.
    c.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });
});

describe('SPEC rule 2: window start is exclusive', () => {
  test('rule 2: a request at t0 still counts at t0 + windowMs - 1', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(999);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('rule 2: a request at t0 no longer counts at exactly t0 + windowMs', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('SPEC rule 3: only allowed requests count', () => {
  test('rule 3: rejected requests do not consume a slot', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('k').allowed).toBe(true); // t=0 allowed
    c.set(500);
    expect(limiter.tryAcquire('k').allowed).toBe(false); // rejected, not recorded
    c.set(1000);
    // If the rejection had been recorded at t=500, this would still be blocked.
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('rule 3: rejected requests do not extend the wait', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    limiter.tryAcquire('k'); // allowed at t=0
    c.set(400);
    const first = limiter.tryAcquire('k'); // rejected
    c.set(600);
    const second = limiter.tryAcquire('k'); // rejected
    expect(first.retryAfterMs).toBe(600);
    expect(second.retryAfterMs).toBe(400);
  });
});

describe('SPEC rule 4: return value shape', () => {
  test('rule 4: allowed result has remaining = free slots after the call and retryAfterMs = 0', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  test('rule 4: rejected result has remaining = 0 and retryAfterMs = time until oldest counted request leaves', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    limiter.tryAcquire('k'); // t=0
    c.set(300);
    limiter.tryAcquire('k'); // t=300
    c.set(500);
    expect(limiter.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 500 });
  });

  test('rule 4: retryAfterMs is exact: waiting that long frees a slot, one ms less does not', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    limiter.tryAcquire('k'); // t=0
    c.set(250);
    const denied = limiter.tryAcquire('k');
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterMs).toBe(750);

    c.set(250 + denied.retryAfterMs - 1);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    c.set(250 + denied.retryAfterMs);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('SPEC rule 5: keys are independent', () => {
  test('rule 5: exhausting one key does not affect another key', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('a').allowed).toBe(true);
    expect(limiter.tryAcquire('a').allowed).toBe(false);
    expect(limiter.tryAcquire('b').allowed).toBe(true);
  });

  test('rule 5: remaining and retryAfterMs are per key', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    limiter.tryAcquire('a');
    limiter.tryAcquire('a');
    expect(limiter.tryAcquire('b')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
  });
});

describe('SPEC rule 6: time source', () => {
  test('rule 6: uses options.now() when given', () => {
    const now = vi.fn(() => 42);
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now });
    limiter.tryAcquire('k');
    expect(now).toHaveBeenCalled();
    expect(limiter.tryAcquire('k').retryAfterMs).toBe(1000);
  });

  test('rule 6: falls back to Date.now() when now is not given', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(10_000);
      const limiter = createRateLimiter({ limit: 1, windowMs: 1000 });
      expect(limiter.tryAcquire('k').allowed).toBe(true);
      vi.setSystemTime(10_999);
      expect(limiter.tryAcquire('k').allowed).toBe(false);
      vi.setSystemTime(11_000);
      expect(limiter.tryAcquire('k').allowed).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  test('rule 6: time never goes backwards; a clock step back is treated as the last seen time', () => {
    const c = clock(1000);
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('k').allowed).toBe(true); // at 1000
    c.set(500); // clock steps back
    const denied = limiter.tryAcquire('k');
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterMs).toBe(1000); // measured from 1000, not 500
  });
});

describe('SPEC rule 7: argument validation', () => {
  test.each([0, -1, 1.5, NaN, Infinity])('rule 7: throws RangeError for limit = %s', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });

  test('rule 7: accepts limit = 1', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 1000 })).not.toThrow();
  });

  test.each([0, -5, NaN, Infinity, -Infinity])(
    'rule 7: throws RangeError for windowMs = %s',
    (windowMs) => {
      expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
    },
  );

  test('rule 7: accepts a small positive fractional windowMs', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 0.5 })).not.toThrow();
  });
});
