import { describe, expect, test } from 'vitest';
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

describe('SPEC rule 1: allowed when fewer than limit counted requests are in (t - windowMs, t]', () => {
  test('rule 1: allows exactly `limit` requests in one window and rejects the next', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('rule 1: a sliding window, not a fixed one, blocks a double burst at the window edge', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(900);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    // Fixed window would reset at 1000; sliding window still counts both requests.
    c.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });
});

describe('SPEC rule 2: window start is exclusive', () => {
  test('rule 2: a request at t0 still counts at t0 + windowMs - 1', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    c.set(100);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(1099);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('rule 2: a request at t0 no longer counts at exactly t0 + windowMs', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    c.set(100);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(1100);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('SPEC rule 3: only allowed requests count', () => {
  test('rule 3: rejected requests do not use a slot', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    c.set(0);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(500);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    // Only the t=0 request counts, so it frees up at t=1000 regardless of the rejections.
    c.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('rule 3: rejected requests do not extend the wait', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('k').allowed).toBe(true); // t=0
    c.set(400);
    const rejected = limiter.tryAcquire('k');
    expect(rejected.retryAfterMs).toBe(600);
    c.set(700);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    c.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('SPEC rule 4: return value { allowed, remaining, retryAfterMs }', () => {
  test('rule 4: remaining counts free slots after this call', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('k').remaining).toBe(2);
    expect(limiter.tryAcquire('k').remaining).toBe(1);
    expect(limiter.tryAcquire('k').remaining).toBe(0);
  });

  test('rule 4: remaining is 0 when a request is rejected', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    limiter.tryAcquire('k');
    expect(limiter.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
  });

  test('rule 4: retryAfterMs is 0 when allowed', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
  });

  test('rule 4: retryAfterMs is the time until the oldest counted request leaves the window', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(100);
    limiter.tryAcquire('k'); // oldest, t=100
    c.set(300);
    limiter.tryAcquire('k'); // t=300
    c.set(600);
    // Oldest (100) leaves at 1100, so 500 ms from now.
    expect(limiter.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 500 });
    c.set(1100);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('SPEC rule 5: keys are independent', () => {
  test('rule 5: exhausting one key does not affect another', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('a').allowed).toBe(true);
    expect(limiter.tryAcquire('a').allowed).toBe(false);
    expect(limiter.tryAcquire('b').allowed).toBe(true);
    expect(limiter.tryAcquire('b').allowed).toBe(false);
  });

  test('rule 5: remaining and retryAfterMs are per key', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    limiter.tryAcquire('a');
    expect(limiter.tryAcquire('b').remaining).toBe(1);
  });
});

describe('SPEC rule 6: clock source and monotonicity', () => {
  test('rule 6: uses options.now() when given', () => {
    let calls = 0;
    const limiter = createRateLimiter({
      limit: 1,
      windowMs: 1000,
      now: () => {
        calls++;
        return 0;
      },
    });
    limiter.tryAcquire('k');
    expect(calls).toBe(1);
  });

  test('rule 6: falls back to Date.now() when now is not given', () => {
    const original = Date.now;
    let value = 5000;
    Date.now = () => value;
    try {
      const limiter = createRateLimiter({ limit: 1, windowMs: 1000 });
      expect(limiter.tryAcquire('k').allowed).toBe(true);
      value = 5500;
      expect(limiter.tryAcquire('k').allowed).toBe(false);
      value = 6000;
      expect(limiter.tryAcquire('k').allowed).toBe(true);
    } finally {
      Date.now = original;
    }
  });

  test('rule 6: time never goes backwards; a clock that regresses is clamped', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    c.set(2000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    // Clock jumps back to 500. Treated as 2000, so the t=2000 request still counts.
    c.set(500);
    const rejected = limiter.tryAcquire('k');
    expect(rejected.allowed).toBe(false);
    expect(rejected.retryAfterMs).toBe(1000);
  });
});

describe('SPEC rule 7: argument validation throws RangeError', () => {
  const now = () => 0;

  test.each([0, -1, 1.5, NaN, Infinity, -Infinity])('rule 7: limit %p is rejected', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000, now })).toThrow(RangeError);
  });

  test.each([0, -5, NaN, Infinity, -Infinity])('rule 7: windowMs %p is rejected', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs, now })).toThrow(RangeError);
  });

  test('rule 7: valid options do not throw', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 0.5, now })).not.toThrow();
    expect(() => createRateLimiter({ limit: 10, windowMs: 1000, now })).not.toThrow();
  });
});
