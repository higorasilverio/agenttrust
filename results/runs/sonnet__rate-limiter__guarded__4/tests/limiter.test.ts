import { expect, test } from 'vitest';
import { createRateLimiter } from '../src/index';

function setup(limit = 2, windowMs = 1000) {
  let t = 0;
  const limiter = createRateLimiter({ limit, windowMs, now: () => t });
  return { limiter, set: (v: number) => (t = v) };
}

test('rule 1: sliding window, no double burst at the edge', () => {
  const { limiter, set } = setup(2, 1000);
  set(900);
  expect(limiter.tryAcquire('k').allowed).toBe(true);
  expect(limiter.tryAcquire('k').allowed).toBe(true);
  set(1100);
  expect(limiter.tryAcquire('k').allowed).toBe(false);
});

test('rule 2: window start is exclusive', () => {
  const { limiter, set } = setup(1, 1000);
  set(10);
  expect(limiter.tryAcquire('k').allowed).toBe(true);
  set(1009);
  expect(limiter.tryAcquire('k').allowed).toBe(false);
  set(1010);
  expect(limiter.tryAcquire('k').allowed).toBe(true);
});

test('rule 3: rejected requests do not count or extend the wait', () => {
  const { limiter, set } = setup(1, 1000);
  set(0);
  limiter.tryAcquire('k');
  set(500);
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
});

test('rule 5: keys are independent', () => {
  const { limiter } = setup(1, 1000);
  expect(limiter.tryAcquire('a').allowed).toBe(true);
  expect(limiter.tryAcquire('a').allowed).toBe(false);
  expect(limiter.tryAcquire('b').allowed).toBe(true);
});

test('rule 6: uses injected clock, never goes backwards, defaults to Date.now', () => {
  const { limiter, set } = setup(1, 1000);
  set(5000);
  expect(limiter.tryAcquire('k').allowed).toBe(true);
  set(1000); // clock goes backwards: treated as 5000
  const d = limiter.tryAcquire('k');
  expect(d.allowed).toBe(false);
  expect(d.retryAfterMs).toBe(1000);

  const real = createRateLimiter({ limit: 1, windowMs: 60000 });
  expect(real.tryAcquire('k').allowed).toBe(true);
  expect(real.tryAcquire('k').allowed).toBe(false);
});

test('rule 7: validates options', () => {
  for (const limit of [0, -1, 1.5, NaN, Infinity]) {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  }
  for (const windowMs of [0, -5, NaN, Infinity]) {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  }
  expect(() => createRateLimiter({ limit: 1, windowMs: 0.5 })).not.toThrow();
});
