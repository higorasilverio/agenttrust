import { expect, test } from 'vitest';
import { createRateLimiter } from '../src/index';

function clock() {
  let time = 0;
  return { now: () => time, set: (value: number) => (time = value) };
}

test('acceptance: allows requests up to the limit, then rejects', () => {
  const { now } = clock();
  const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now });

  expect(limiter.tryAcquire('key').allowed).toBe(true);
  expect(limiter.tryAcquire('key').allowed).toBe(true);
  expect(limiter.tryAcquire('key').allowed).toBe(false);
});

test('acceptance: allows requests again after the window has passed', () => {
  const time = clock();
  const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: time.now });

  expect(limiter.tryAcquire('key').allowed).toBe(true);
  time.set(5000);
  expect(limiter.tryAcquire('key').allowed).toBe(true);
});

test('acceptance: keys do not share a limit', () => {
  const { now } = clock();
  const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now });

  expect(limiter.tryAcquire('a').allowed).toBe(true);
  expect(limiter.tryAcquire('b').allowed).toBe(true);
});
