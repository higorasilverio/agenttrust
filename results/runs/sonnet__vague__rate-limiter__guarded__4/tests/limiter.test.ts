import { describe, expect, test } from 'vitest';
import { createRateLimiter } from '../src/index';

function setup(limit: number, windowMs: number) {
  let t = 0;
  const limiter = createRateLimiter({ limit, windowMs, now: () => t });
  return { limiter, set: (v: number) => (t = v) };
}

describe('rate limiter', () => {
  test('remaining counts down and rejects at limit', () => {
    const { limiter } = setup(3, 1000);
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k').remaining).toBe(1);
    expect(limiter.tryAcquire('k').remaining).toBe(0);
    expect(limiter.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
  });

  test('request stops counting exactly windowMs later', () => {
    const { limiter, set } = setup(1, 1000);
    limiter.tryAcquire('k');
    set(999);
    const d = limiter.tryAcquire('k');
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBe(1);
    set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('true sliding window: no double burst at window edge', () => {
    const { limiter, set } = setup(2, 1000);
    set(900);
    limiter.tryAcquire('k');
    limiter.tryAcquire('k');
    set(1100); // a fixed window would reset here
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    set(1900);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('sliding: requests expire individually', () => {
    const { limiter, set } = setup(2, 1000);
    limiter.tryAcquire('k'); // t=0
    set(500);
    limiter.tryAcquire('k'); // t=500
    set(1000); // first expired, second not
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    const d = limiter.tryAcquire('k');
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBe(500);
  });

  test('rejected requests do not count', () => {
    const { limiter, set } = setup(1, 1000);
    limiter.tryAcquire('k'); // t=0
    set(500);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('keys are independent', () => {
    const { limiter } = setup(1, 1000);
    limiter.tryAcquire('a');
    expect(limiter.tryAcquire('a').allowed).toBe(false);
    expect(limiter.tryAcquire('b').allowed).toBe(true);
  });

  test('invalid options throw RangeError', () => {
    const bads = [
      { limit: 0, windowMs: 1000 },
      { limit: -1, windowMs: 1000 },
      { limit: 1.5, windowMs: 1000 },
      { limit: NaN, windowMs: 1000 },
      { limit: 1, windowMs: 0 },
      { limit: 1, windowMs: -5 },
      { limit: 1, windowMs: Infinity },
      { limit: 1, windowMs: NaN },
    ];
    for (const bad of bads) {
      expect(() => createRateLimiter(bad)).toThrow(RangeError);
    }
  });

  test('defaults to Date.now', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60000 });
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });
});
