import { describe, expect, test } from 'vitest';
import { createRateLimiter } from '../src/index';

function clock() {
  let time = 0;
  return { now: () => time, set: (v: number) => (time = v) };
}

describe('rate limiter', () => {
  test('limit per key: allows up to limit then rejects', () => {
    const c = clock();
    const l = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect([1, 2, 3, 4].map(() => l.tryAcquire('k').allowed)).toEqual([true, true, true, false]);
  });

  test('keys are independent', () => {
    const c = clock();
    const l = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(l.tryAcquire('a').allowed).toBe(true);
    expect(l.tryAcquire('a').allowed).toBe(false);
    expect(l.tryAcquire('b').allowed).toBe(true);
  });

  test('remaining counts down and is 0 when rejected', () => {
    const c = clock();
    const l = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    expect(l.tryAcquire('k').remaining).toBe(1);
    expect(l.tryAcquire('k').remaining).toBe(0);
    expect(l.tryAcquire('k')).toMatchObject({ allowed: false, remaining: 0 });
  });

  test('request stops counting exactly windowMs after it was made', () => {
    const c = clock();
    const l = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(l.tryAcquire('k').allowed).toBe(true);
    c.set(999);
    expect(l.tryAcquire('k').allowed).toBe(false);
    c.set(1000);
    expect(l.tryAcquire('k').allowed).toBe(true);
  });

  test('true sliding window: no double burst at the window edge', () => {
    const c = clock();
    const l = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(900);
    expect(l.tryAcquire('k').allowed).toBe(true);
    expect(l.tryAcquire('k').allowed).toBe(true);
    c.set(1100); // would be a new fixed window
    expect(l.tryAcquire('k').allowed).toBe(false);
    c.set(1900);
    expect(l.tryAcquire('k').allowed).toBe(true);
  });

  test('sliding: requests expire individually', () => {
    const c = clock();
    const l = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    l.tryAcquire('k'); // t=0
    c.set(600);
    l.tryAcquire('k'); // t=600
    c.set(1000);
    expect(l.tryAcquire('k')).toMatchObject({ allowed: true, remaining: 0 });
    expect(l.tryAcquire('k').allowed).toBe(false);
  });

  test('rejected requests do not count against the limit', () => {
    const c = clock();
    const l = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    l.tryAcquire('k'); // t=0
    c.set(500);
    expect(l.tryAcquire('k').allowed).toBe(false);
    c.set(1000); // first expired; rejected one at 500 must not count
    expect(l.tryAcquire('k').allowed).toBe(true);
  });

  test('retryAfterMs tells how long to wait', () => {
    const c = clock();
    const l = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(l.tryAcquire('k').retryAfterMs).toBe(0);
    c.set(300);
    const d = l.tryAcquire('k');
    expect(d.retryAfterMs).toBe(700);
    c.set(300 + d.retryAfterMs);
    expect(l.tryAcquire('k').allowed).toBe(true);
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
    const l = createRateLimiter({ limit: 1, windowMs: 60000 });
    expect(l.tryAcquire('k').allowed).toBe(true);
    expect(l.tryAcquire('k').allowed).toBe(false);
  });
});
