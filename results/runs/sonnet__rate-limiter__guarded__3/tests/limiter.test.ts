import { describe, expect, test } from 'vitest';
import { createRateLimiter } from '../src/index';

function clock(start = 0) {
  let time = start;
  return { now: () => time, set: (v: number) => (time = v) };
}

describe('rate limiter spec', () => {
  test('rule 1: allows only while fewer than limit in window', () => {
    const c = clock();
    const l = createRateLimiter({ limit: 2, windowMs: 100, now: c.now });
    expect(l.tryAcquire('k').allowed).toBe(true);
    c.set(50);
    expect(l.tryAcquire('k').allowed).toBe(true);
    c.set(99);
    expect(l.tryAcquire('k').allowed).toBe(false);
    c.set(100); // first left, second (t=50) still counts
    expect(l.tryAcquire('k').allowed).toBe(true);
    expect(l.tryAcquire('k').allowed).toBe(false);
  });

  test('rule 1: sliding, no double burst at window edge', () => {
    const c = clock();
    const l = createRateLimiter({ limit: 2, windowMs: 100, now: c.now });
    c.set(90);
    l.tryAcquire('k');
    l.tryAcquire('k');
    c.set(110);
    expect(l.tryAcquire('k').allowed).toBe(false);
  });

  test('rule 2: window start is exclusive', () => {
    const c = clock(10);
    const l = createRateLimiter({ limit: 1, windowMs: 100, now: c.now });
    expect(l.tryAcquire('k').allowed).toBe(true);
    c.set(109);
    expect(l.tryAcquire('k').allowed).toBe(false);
    c.set(110);
    expect(l.tryAcquire('k').allowed).toBe(true);
  });

  test('rule 3: rejected requests do not use a slot or extend the wait', () => {
    const c = clock();
    const l = createRateLimiter({ limit: 1, windowMs: 100, now: c.now });
    l.tryAcquire('k');
    c.set(50);
    expect(l.tryAcquire('k').retryAfterMs).toBe(50);
    c.set(90);
    expect(l.tryAcquire('k').retryAfterMs).toBe(10);
    c.set(100);
    expect(l.tryAcquire('k').allowed).toBe(true);
  });

  test('rule 4: remaining and retryAfterMs', () => {
    const c = clock();
    const l = createRateLimiter({ limit: 3, windowMs: 100, now: c.now });
    expect(l.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    c.set(10);
    expect(l.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    c.set(20);
    expect(l.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    c.set(30);
    expect(l.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 70 });
  });

  test('rule 5: keys are independent', () => {
    const l = createRateLimiter({ limit: 1, windowMs: 100, now: clock().now });
    expect(l.tryAcquire('a').allowed).toBe(true);
    expect(l.tryAcquire('a').allowed).toBe(false);
    expect(l.tryAcquire('b').allowed).toBe(true);
  });

  test('rule 6: uses options.now when given', () => {
    const c = clock(1000);
    const l = createRateLimiter({ limit: 1, windowMs: 100, now: c.now });
    l.tryAcquire('k');
    expect(l.tryAcquire('k').retryAfterMs).toBe(100);
  });

  test('rule 6: falls back to Date.now', () => {
    const orig = Date.now;
    let t = 5000;
    Date.now = () => t;
    try {
      const l = createRateLimiter({ limit: 1, windowMs: 100 });
      expect(l.tryAcquire('k').allowed).toBe(true);
      t = 5040;
      expect(l.tryAcquire('k').retryAfterMs).toBe(60);
      t = 5100;
      expect(l.tryAcquire('k').allowed).toBe(true);
    } finally {
      Date.now = orig;
    }
  });

  test('rule 6: time never goes backwards', () => {
    const c = clock(1000);
    const l = createRateLimiter({ limit: 1, windowMs: 100, now: c.now });
    l.tryAcquire('k');
    c.set(500); // clock goes back; treated as 1000
    const d = l.tryAcquire('k');
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBe(100);
    expect(l.tryAcquire('other').allowed).toBe(true);
    c.set(1100);
    expect(l.tryAcquire('other').allowed).toBe(true);
  });

  test('rule 7: validates options', () => {
    const ok = { limit: 1, windowMs: 1 };
    for (const limit of [0, -1, 1.5, NaN, Infinity]) {
      expect(() => createRateLimiter({ ...ok, limit })).toThrow(RangeError);
    }
    for (const windowMs of [0, -5, NaN, Infinity, -Infinity]) {
      expect(() => createRateLimiter({ ...ok, windowMs })).toThrow(RangeError);
    }
    expect(() => createRateLimiter(ok)).not.toThrow();
  });
});
