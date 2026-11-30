import { describe, expect, test } from 'vitest';
import { createRateLimiter } from '../src/index';

function clock(start = 0) {
  let time = start;
  return {
    now: () => time,
    set: (value: number) => (time = value),
  };
}

describe('SPEC rule 1: sliding window admission', () => {
  test('rule 1: admits while fewer than limit requests are inside the window', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now: time.now });

    expect(limiter.tryAcquire('k').allowed).toBe(true);
    time.set(100);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    time.set(200);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    time.set(300);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('rule 1: a sliding window does not allow an edge double burst', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: time.now });

    time.set(900);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    time.set(1000);
    // Fixed windows would reset here; a sliding window still counts 900.
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });
});

describe('SPEC rule 2: window start is exclusive', () => {
  test('rule 2: a request at t0 still counts at t0 + windowMs - 1', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: time.now });

    time.set(500);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    time.set(1499);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('rule 2: a request at t0 no longer counts at exactly t0 + windowMs', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: time.now });

    time.set(500);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    time.set(1500);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('SPEC rule 3: rejected requests do not count', () => {
  test('rule 3: rejected requests do not use a slot', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: time.now });

    expect(limiter.tryAcquire('k').allowed).toBe(true);
    time.set(100);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    time.set(200);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    // The only allowed request was at 0, so it frees up at 1000.
    time.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('rule 3: rejected requests do not extend the wait', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: time.now });

    expect(limiter.tryAcquire('k').allowed).toBe(true);
    time.set(600);
    expect(limiter.tryAcquire('k').retryAfterMs).toBe(400);
    time.set(900);
    expect(limiter.tryAcquire('k').retryAfterMs).toBe(100);
    time.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('SPEC rule 4: return value', () => {
  test('rule 4: allowed result reports remaining slots and zero retryAfterMs', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now: time.now });

    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  test('rule 4: rejected result has remaining 0 and retryAfterMs until oldest leaves', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: time.now });

    time.set(100);
    limiter.tryAcquire('k');
    time.set(300);
    limiter.tryAcquire('k');
    time.set(400);
    // Oldest counted request is at 100, leaves at 1100. 1100 - 400 = 700.
    expect(limiter.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 700 });
  });

  test('rule 4: remaining recovers as old requests leave the window', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: time.now });

    limiter.tryAcquire('k'); // t=0
    time.set(500);
    limiter.tryAcquire('k'); // t=500
    time.set(1000);
    // t=0 has left the window, so one slot is free again.
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });
});

describe('SPEC rule 5: keys are independent', () => {
  test('rule 5: exhausting one key does not affect another', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: time.now });

    expect(limiter.tryAcquire('a').allowed).toBe(true);
    expect(limiter.tryAcquire('a').allowed).toBe(false);
    expect(limiter.tryAcquire('b').allowed).toBe(true);
    expect(limiter.tryAcquire('b').allowed).toBe(false);
  });

  test('rule 5: remaining is computed per key', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: time.now });

    limiter.tryAcquire('a');
    expect(limiter.tryAcquire('b')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
  });
});

describe('SPEC rule 6: clock source and monotonicity', () => {
  test('rule 6: uses options.now() when provided', () => {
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
    expect(calls).toBeGreaterThan(0);
  });

  test('rule 6: falls back to Date.now() when now is not given', () => {
    const original = Date.now;
    let fake = 10_000;
    Date.now = () => fake;
    try {
      const limiter = createRateLimiter({ limit: 1, windowMs: 1000 });
      expect(limiter.tryAcquire('k').allowed).toBe(true);
      expect(limiter.tryAcquire('k').allowed).toBe(false);
      fake = 11_000;
      expect(limiter.tryAcquire('k').allowed).toBe(true);
    } finally {
      Date.now = original;
    }
  });

  test('rule 6: time never goes backwards; a regressing clock is clamped', () => {
    const time = clock(1000);
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: time.now });

    expect(limiter.tryAcquire('k').allowed).toBe(true);
    // Clock reports an earlier time. It must be treated as 1000, not 500.
    time.set(500);
    expect(limiter.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
  });
});

describe('SPEC rule 7: argument validation', () => {
  test.each([0, -1, 1.5, NaN, Infinity])('rule 7: rejects limit %s', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });

  test.each([0, -5, NaN, Infinity, -Infinity])('rule 7: rejects windowMs %s', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });

  test('rule 7: accepts a valid limit of 1 and a fractional positive windowMs', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 0.5 })).not.toThrow();
  });
});
