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

describe('rule 1: allowed when fewer than limit allowed requests are in (t - windowMs, t]', () => {
  test('rule 1: a request is allowed while the count in the window is below limit', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(10);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(20);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(30);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('rule 1: a sliding window, not a fixed one, is used at the window edge', () => {
    // Fixed window of 1000ms would reset at 1000; sliding must not.
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(900);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(950);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(1000); // window (0, 1000] still holds both 900 and 950
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    c.set(1001); // window (1, 1001] still holds both 900 and 950
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    c.set(1900); // window (900, 1900] excludes 900, keeps 950
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('rule 2: window start is exclusive', () => {
  test('rule 2: a request made at t0 no longer counts at exactly t0 + windowMs', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    c.set(100);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(1099);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    c.set(1100);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('rule 2: a request at t0 still counts one ms before t0 + windowMs', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    c.set(0);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(999);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });
});

describe('rule 3: only allowed requests count', () => {
  test('rule 3: a rejected request does not use a slot', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    c.set(0);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(500);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    // The rejection at 500 must not be counted, so the slot from 0 frees at 1000.
    c.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('rule 3: a rejected request does not extend the wait', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    c.set(0);
    limiter.tryAcquire('k');
    c.set(600);
    const rejected = limiter.tryAcquire('k');
    expect(rejected.allowed).toBe(false);
    expect(rejected.retryAfterMs).toBe(400);
    c.set(900);
    expect(limiter.tryAcquire('k').retryAfterMs).toBe(100);
  });
});

describe('rule 4: return shape of tryAcquire', () => {
  test('rule 4: allowed result has remaining = free slots after this call and retryAfterMs 0', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  test('rule 4: rejected result has remaining 0 and retryAfterMs until the oldest counted request leaves', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(100);
    limiter.tryAcquire('k');
    c.set(300);
    limiter.tryAcquire('k');
    c.set(400);
    // Oldest counted is at 100; it leaves at 1100. 1100 - 400 = 700.
    expect(limiter.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 700 });
  });

  test('rule 4: retryAfterMs is the wait until a retry would succeed', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    limiter.tryAcquire('k'); // at 0
    c.set(250);
    const rejected = limiter.tryAcquire('k');
    expect(rejected.retryAfterMs).toBe(750);
    c.set(250 + rejected.retryAfterMs);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('rule 5: keys are independent', () => {
  test('rule 5: exhausting one key does not affect another', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('a').allowed).toBe(true);
    expect(limiter.tryAcquire('a').allowed).toBe(false);
    expect(limiter.tryAcquire('b').allowed).toBe(true);
  });

  test('rule 5: remaining and retryAfterMs are tracked per key', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    limiter.tryAcquire('a');
    expect(limiter.tryAcquire('b')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(limiter.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });
});

describe('rule 6: clock source and monotonic time', () => {
  test('rule 6: uses options.now when given', () => {
    const now = vi.fn(() => 5000);
    const dateSpy = vi.spyOn(Date, 'now');
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now });
    limiter.tryAcquire('k');
    expect(now).toHaveBeenCalled();
    expect(dateSpy).not.toHaveBeenCalled();
    dateSpy.mockRestore();
  });

  test('rule 6: falls back to Date.now when options.now is not given', () => {
    const dateSpy = vi.spyOn(Date, 'now').mockReturnValue(1_000_000);
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000 });
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    dateSpy.mockReturnValue(1_000_999);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    dateSpy.mockReturnValue(1_001_000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    dateSpy.mockRestore();
  });

  test('rule 6: time never goes backwards, so a clock that regresses is clamped', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    c.set(5000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    // Clock jumps back; the limiter must still treat it as 5000.
    c.set(1000);
    const rejected = limiter.tryAcquire('k');
    expect(rejected.allowed).toBe(false);
    expect(rejected.retryAfterMs).toBe(1000);
  });
});

describe('rule 7: input validation throws RangeError', () => {
  const base = { now: () => 0 };

  test.each([0, -1, 1.5, NaN, Infinity, -Infinity])('rule 7: limit %s throws RangeError', (limit) => {
    expect(() => createRateLimiter({ ...base, limit, windowMs: 1000 })).toThrow(RangeError);
  });

  test('rule 7: limit of 1 is accepted', () => {
    expect(() => createRateLimiter({ ...base, limit: 1, windowMs: 1000 })).not.toThrow();
  });

  test.each([0, -5, NaN, Infinity, -Infinity])('rule 7: windowMs %s throws RangeError', (windowMs) => {
    expect(() => createRateLimiter({ ...base, limit: 1, windowMs })).toThrow(RangeError);
  });

  test('rule 7: a fractional positive windowMs is accepted', () => {
    expect(() => createRateLimiter({ ...base, limit: 1, windowMs: 0.5 })).not.toThrow();
  });
});
