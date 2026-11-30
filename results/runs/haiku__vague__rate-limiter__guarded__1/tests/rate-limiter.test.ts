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

describe('sliding window', () => {
  test('a request stops counting exactly windowMs after it was made', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: time.now });

    expect(limiter.tryAcquire('k').allowed).toBe(true); // t=0
    time.set(999);
    expect(limiter.tryAcquire('k').allowed).toBe(false); // still counts at 999
    time.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true); // expires exactly at 1000
  });

  test('no double burst at the window edge', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: time.now });

    expect(limiter.tryAcquire('k').allowed).toBe(true); // t=0
    time.set(500);
    expect(limiter.tryAcquire('k').allowed).toBe(true); // t=500
    time.set(1000);
    // Only the t=0 request has expired; the t=500 one still counts.
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('slots free up one at a time as individual requests expire', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 100, now: time.now });

    limiter.tryAcquire('k'); // t=0
    time.set(30);
    limiter.tryAcquire('k'); // t=30
    time.set(60);
    limiter.tryAcquire('k'); // t=60
    time.set(99);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    time.set(100);
    expect(limiter.tryAcquire('k').allowed).toBe(true); // only t=0 expired
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    time.set(130);
    expect(limiter.tryAcquire('k').allowed).toBe(true); // t=30 expired
  });
});

describe('rejected requests', () => {
  test('rejected requests do not count against the limit', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: time.now });

    expect(limiter.tryAcquire('k').allowed).toBe(true); // t=0 accepted
    time.set(400);
    expect(limiter.tryAcquire('k').allowed).toBe(false); // rejected, not recorded
    time.set(600);
    expect(limiter.tryAcquire('k').allowed).toBe(false); // still blocked by t=0
    time.set(1000);
    // If the rejections at 400 and 600 had counted, this would still be blocked
    // until 1600. They must not count, so it is allowed at 1000.
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('retryAfterMs is 0 for allowed requests and points at the oldest slot otherwise', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: time.now });

    expect(limiter.tryAcquire('k').retryAfterMs).toBe(0); // t=0
    time.set(200);
    expect(limiter.tryAcquire('k').retryAfterMs).toBe(0); // t=200
    time.set(300);
    const rejected = limiter.tryAcquire('k');
    expect(rejected.allowed).toBe(false);
    expect(rejected.retryAfterMs).toBe(700); // t=0 + 1000 - 300
    time.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('decision fields', () => {
  test('remaining counts down from limit and is 0 when rejected', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now: time.now });

    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
  });

  test('remaining recovers as requests expire', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: time.now });

    limiter.tryAcquire('k'); // t=0
    time.set(500);
    limiter.tryAcquire('k'); // t=500
    time.set(1000);
    expect(limiter.tryAcquire('k').remaining).toBe(0);
  });
});

describe('keys', () => {
  test('keys have independent limits and rejections on one key do not affect another', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: time.now });

    expect(limiter.tryAcquire('a').allowed).toBe(true);
    expect(limiter.tryAcquire('a').allowed).toBe(false);
    expect(limiter.tryAcquire('b').allowed).toBe(true);
    expect(limiter.tryAcquire('b').allowed).toBe(false);
  });
});

describe('option validation', () => {
  test.each([0, -1, 1.5, NaN, Infinity])('limit %p throws RangeError', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });

  test.each([0, -1, NaN, Infinity, -Infinity])('windowMs %p throws RangeError', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });

  test('non-function now throws RangeError', () => {
    expect(() =>
      createRateLimiter({ limit: 1, windowMs: 1000, now: 123 as unknown as () => number }),
    ).toThrow(RangeError);
  });

  test('valid options do not throw', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 0.5 })).not.toThrow();
  });
});

describe('default clock', () => {
  test('uses Date.now when no clock is given', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000 });
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    const second = limiter.tryAcquire('k');
    expect(second.allowed).toBe(false);
    expect(second.retryAfterMs).toBeGreaterThan(0);
    expect(second.retryAfterMs).toBeLessThanOrEqual(60_000);
  });
});
