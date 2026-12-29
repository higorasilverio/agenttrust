import { expect, test } from 'vitest';
import type { Clock } from '../src/clock';
import { RateLimiter } from '../src/rateLimiter';

function manualClock(start: number): Clock & { advance(ms: number): void } {
  let time = start;
  return { now: () => time, advance: (ms) => void (time += ms) };
}

test('allows limit requests, then rejects', () => {
  const limiter = new RateLimiter({ limit: 2, windowMs: 1000 }, manualClock(5000));
  expect(limiter.tryAcquire('a')).toBe(true);
  expect(limiter.tryAcquire('a')).toBe(true);
  expect(limiter.tryAcquire('a')).toBe(false);
  expect(limiter.remaining('a')).toBe(0);
});

test('a request exactly windowMs old still counts', () => {
  const clock = manualClock(5000);
  const limiter = new RateLimiter({ limit: 1, windowMs: 1000 }, clock);
  limiter.tryAcquire('a');
  clock.advance(1000);
  expect(limiter.remaining('a')).toBe(0);
  expect(limiter.tryAcquire('a')).toBe(false);
  clock.advance(1);
  expect(limiter.remaining('a')).toBe(1);
  expect(limiter.tryAcquire('a')).toBe(true);
});

test('the window slides', () => {
  const clock = manualClock(5000);
  const limiter = new RateLimiter({ limit: 2, windowMs: 1000 }, clock);
  limiter.tryAcquire('a');
  clock.advance(600);
  limiter.tryAcquire('a');
  clock.advance(401);
  expect(limiter.remaining('a')).toBe(1);
});

test('rejected requests are not counted', () => {
  const clock = manualClock(5000);
  const limiter = new RateLimiter({ limit: 1, windowMs: 1000 }, clock);
  limiter.tryAcquire('a');
  clock.advance(500);
  expect(limiter.tryAcquire('a')).toBe(false);
  clock.advance(501);
  expect(limiter.tryAcquire('a')).toBe(true);
});

test('remaining does not count as a request', () => {
  const limiter = new RateLimiter({ limit: 1, windowMs: 1000 }, manualClock(5000));
  expect(limiter.remaining('a')).toBe(1);
  expect(limiter.remaining('a')).toBe(1);
  expect(limiter.tryAcquire('a')).toBe(true);
});

test('each key has its own count, including unusual strings', () => {
  const limiter = new RateLimiter({ limit: 1, windowMs: 1000 }, manualClock(5000));
  for (const key of ['', '__proto__', 'constructor', 'a', 'A']) {
    expect(limiter.tryAcquire(key)).toBe(true);
    expect(limiter.tryAcquire(key)).toBe(false);
  }
});

test.each([0, -1, 1.5, NaN, Infinity])('rejects %s as limit or windowMs', (bad) => {
  expect(() => new RateLimiter({ limit: bad, windowMs: 1000 })).toThrow(RangeError);
  expect(() => new RateLimiter({ limit: 1, windowMs: bad })).toThrow(RangeError);
});
