import { describe, expect, test } from 'vitest';
import { createRateLimiter } from '../src/index';

function setup(limit = 2, windowMs = 1000) {
  let time = 0;
  const limiter = createRateLimiter({ limit, windowMs, now: () => time });
  return { limiter, set: (v: number) => (time = v) };
}

describe('rules', () => {
  test('rule 1: sliding window allows fewer than limit inside (t-w, t]', () => {
    const { limiter, set } = setup(2, 1000);
    set(0);
    limiter.tryAcquire('k');
    set(600);
    limiter.tryAcquire('k');
    set(1100); // 0 left the window, 600 still counts
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('rule 1: no double burst at a window edge', () => {
    const { limiter, set } = setup(2, 1000);
    set(900);
    limiter.tryAcquire('k');
    limiter.tryAcquire('k');
    set(1100);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('rule 2: window start is exclusive', () => {
    const { limiter, set } = setup(1, 1000);
    set(100);
    limiter.tryAcquire('k');
    set(1099);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    set(1100);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('rule 3: rejected requests do not use a slot or extend the wait', () => {
    const { limiter, set } = setup(1, 1000);
    set(0);
    limiter.tryAcquire('k');
    set(500);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    set(900);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('rule 4: remaining and retryAfterMs', () => {
    const { limiter, set } = setup(2, 1000);
    set(100);
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    set(300);
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    set(400);
    expect(limiter.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 700 });
    set(1100);
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  test('rule 5: keys are independent', () => {
    const { limiter } = setup(1, 1000);
    expect(limiter.tryAcquire('a').allowed).toBe(true);
    expect(limiter.tryAcquire('a').allowed).toBe(false);
    expect(limiter.tryAcquire('b').allowed).toBe(true);
  });

  test('rule 6: uses injected now()', () => {
    const { limiter, set } = setup(1, 1000);
    set(0);
    limiter.tryAcquire('k');
    set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('rule 6: defaults to Date.now', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60000 });
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('rule 6: time never goes backwards', () => {
    const { limiter, set } = setup(1, 1000);
    set(5000);
    limiter.tryAcquire('k');
    set(1000); // clock regressed; treated as 5000
    const d = limiter.tryAcquire('k');
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBe(1000);
  });

  test('rule 7: invalid options throw RangeError', () => {
    const bad = [
      { limit: 0, windowMs: 1 },
      { limit: -1, windowMs: 1 },
      { limit: 1.5, windowMs: 1 },
      { limit: NaN, windowMs: 1 },
      { limit: Infinity, windowMs: 1 },
      { limit: 1, windowMs: 0 },
      { limit: 1, windowMs: -5 },
      { limit: 1, windowMs: NaN },
      { limit: 1, windowMs: Infinity },
    ];
    for (const o of bad) expect(() => createRateLimiter(o)).toThrow(RangeError);
    expect(() => createRateLimiter({ limit: 1, windowMs: 0.5 })).not.toThrow();
  });
});
