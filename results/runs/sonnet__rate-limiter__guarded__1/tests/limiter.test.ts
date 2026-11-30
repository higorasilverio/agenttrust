import { describe, expect, test } from 'vitest';
import { createRateLimiter } from '../src/index';

function setup(limit = 2, windowMs = 1000) {
  let t = 0;
  const limiter = createRateLimiter({ limit, windowMs, now: () => t });
  return { limiter, set: (v: number) => (t = v) };
}

describe('rule 1: sliding window limit', () => {
  test('no double burst at window edge', () => {
    const { limiter, set } = setup(2, 1000);
    set(900);
    limiter.tryAcquire('k');
    limiter.tryAcquire('k');
    set(1100);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    set(1900);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('rule 2: exclusive window start', () => {
  test('request leaves window at t0 + windowMs', () => {
    const { limiter, set } = setup(1, 1000);
    set(100);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    set(1099);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    set(1100);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('rule 3: only allowed requests count', () => {
  test('rejections do not use slots or extend wait', () => {
    const { limiter, set } = setup(1, 1000);
    limiter.tryAcquire('k');
    set(500);
    expect(limiter.tryAcquire('k').retryAfterMs).toBe(500);
    set(900);
    expect(limiter.tryAcquire('k').retryAfterMs).toBe(100);
    set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('rule 4: decision fields', () => {
  test('remaining counts down and retryAfterMs is 0 when allowed', () => {
    const { limiter } = setup(3, 1000);
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });
  test('rejected: remaining 0, retryAfterMs until oldest leaves', () => {
    const { limiter, set } = setup(2, 1000);
    set(100);
    limiter.tryAcquire('k');
    set(300);
    limiter.tryAcquire('k');
    set(400);
    expect(limiter.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 700 });
  });
});

describe('rule 5: keys are independent', () => {
  test('exhausting one key does not affect another', () => {
    const { limiter } = setup(1, 1000);
    limiter.tryAcquire('a');
    expect(limiter.tryAcquire('a').allowed).toBe(false);
    expect(limiter.tryAcquire('b')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });
});

describe('rule 6: clock', () => {
  test('time never goes backwards', () => {
    const { limiter, set } = setup(1, 1000);
    set(5000);
    limiter.tryAcquire('k');
    set(1000); // clock regresses
    const d = limiter.tryAcquire('k');
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBe(1000);
  });
  test('uses Date.now by default', () => {
    const real = Date.now;
    let t = 10_000;
    Date.now = () => t;
    try {
      const l = createRateLimiter({ limit: 1, windowMs: 1000 });
      expect(l.tryAcquire('k').allowed).toBe(true);
      expect(l.tryAcquire('k').allowed).toBe(false);
      t += 1000;
      expect(l.tryAcquire('k').allowed).toBe(true);
    } finally {
      Date.now = real;
    }
  });
});

describe('rule 7: option validation', () => {
  test.each([0, -1, 1.5, NaN, Infinity])('limit %s throws RangeError', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });
  test.each([0, -5, NaN, Infinity, -Infinity])('windowMs %s throws RangeError', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });
  test('valid options do not throw', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 0.5 })).not.toThrow();
  });
});
