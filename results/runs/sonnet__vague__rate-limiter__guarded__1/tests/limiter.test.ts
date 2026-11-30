import { expect, test } from 'vitest';
import { createRateLimiter } from '../src/index';

function setup(limit: number, windowMs: number) {
  let t = 0;
  const limiter = createRateLimiter({ limit, windowMs, now: () => t });
  return { limiter, set: (v: number) => (t = v) };
}

test('true sliding window: no double burst at the edge', () => {
  const { limiter, set } = setup(2, 1000);
  set(900);
  expect(limiter.tryAcquire('k').allowed).toBe(true);
  expect(limiter.tryAcquire('k').allowed).toBe(true);
  set(1100); // a fixed window would reset here
  expect(limiter.tryAcquire('k').allowed).toBe(false);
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

test('rejected requests do not count against the limit', () => {
  const { limiter, set } = setup(1, 1000);
  limiter.tryAcquire('k');
  set(500);
  limiter.tryAcquire('k');
  limiter.tryAcquire('k');
  set(1000);
  expect(limiter.tryAcquire('k').allowed).toBe(true);
});

test('remaining counts down', () => {
  const { limiter } = setup(3, 1000);
  expect(limiter.tryAcquire('k').remaining).toBe(2);
  expect(limiter.tryAcquire('k').remaining).toBe(1);
  expect(limiter.tryAcquire('k').remaining).toBe(0);
  expect(limiter.tryAcquire('k').remaining).toBe(0);
});

test('retryAfterMs is time until the oldest request expires', () => {
  const { limiter, set } = setup(2, 1000);
  set(100);
  expect(limiter.tryAcquire('k').retryAfterMs).toBe(0);
  set(300);
  limiter.tryAcquire('k');
  set(400);
  const d = limiter.tryAcquire('k');
  expect(d).toEqual({ allowed: false, remaining: 0, retryAfterMs: 700 });
  set(400 + d.retryAfterMs);
  expect(limiter.tryAcquire('k').allowed).toBe(true);
});

test('keys are independent', () => {
  const { limiter } = setup(1, 1000);
  limiter.tryAcquire('a');
  expect(limiter.tryAcquire('a').allowed).toBe(false);
  expect(limiter.tryAcquire('b').allowed).toBe(true);
});

test('defaults to Date.now clock', () => {
  const limiter = createRateLimiter({ limit: 1, windowMs: 100000 });
  expect(limiter.tryAcquire('k').allowed).toBe(true);
  expect(limiter.tryAcquire('k').allowed).toBe(false);
});

test('invalid options throw RangeError', () => {
  for (const o of [
    { limit: 0, windowMs: 1000 },
    { limit: -1, windowMs: 1000 },
    { limit: 1.5, windowMs: 1000 },
    { limit: NaN, windowMs: 1000 },
    { limit: 1, windowMs: 0 },
    { limit: 1, windowMs: -5 },
    { limit: 1, windowMs: Infinity },
    { limit: 1, windowMs: NaN },
  ]) {
    expect(() => createRateLimiter(o)).toThrow(RangeError);
  }
});
