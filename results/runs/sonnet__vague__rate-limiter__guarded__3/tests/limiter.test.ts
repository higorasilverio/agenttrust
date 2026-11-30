import { describe, expect, test } from 'vitest';
import { createRateLimiter } from '../src/index';

function setup(limit = 2, windowMs = 1000) {
  let time = 0;
  const limiter = createRateLimiter({ limit, windowMs, now: () => time });
  return { limiter, set: (t: number) => (time = t) };
}

describe('rate limiter', () => {
  test('limit per key: allows up to limit, then rejects', () => {
    const { limiter } = setup(2);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('keys are independent', () => {
    const { limiter } = setup(1);
    limiter.tryAcquire('a');
    expect(limiter.tryAcquire('a').allowed).toBe(false);
    expect(limiter.tryAcquire('b').allowed).toBe(true);
  });

  test('remaining counts down and is 0 when rejected', () => {
    const { limiter } = setup(2);
    expect(limiter.tryAcquire('k').remaining).toBe(1);
    expect(limiter.tryAcquire('k').remaining).toBe(0);
    expect(limiter.tryAcquire('k').remaining).toBe(0);
  });

  test('request stops counting exactly windowMs after it was made', () => {
    const { limiter, set } = setup(1, 1000);
    set(100);
    limiter.tryAcquire('k');
    set(1099);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    set(1100);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('true sliding window: no double burst at window edge', () => {
    const { limiter, set } = setup(2, 1000);
    set(900);
    limiter.tryAcquire('k');
    limiter.tryAcquire('k');
    set(1000); // a fixed window would reset here
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    set(1900);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('sliding: requests expire individually', () => {
    const { limiter, set } = setup(2, 1000);
    limiter.tryAcquire('k'); // t=0
    set(500);
    limiter.tryAcquire('k');
    set(1000); // first expired, second not
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('rejected requests do not count against the limit', () => {
    const { limiter, set } = setup(1, 1000);
    limiter.tryAcquire('k'); // t=0
    set(500);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('retryAfterMs tells how long to wait', () => {
    const { limiter, set } = setup(1, 1000);
    expect(limiter.tryAcquire('k').retryAfterMs).toBe(0);
    set(400);
    const d = limiter.tryAcquire('k');
    expect(d.retryAfterMs).toBe(600);
    set(400 + d.retryAfterMs);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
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

  test('defaults to Date.now clock', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60000 });
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });
});
