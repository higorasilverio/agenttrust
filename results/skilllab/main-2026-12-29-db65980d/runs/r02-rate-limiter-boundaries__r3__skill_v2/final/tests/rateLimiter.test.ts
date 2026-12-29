import { afterEach, expect, test, vi } from 'vitest';
import type { Clock } from '../src/clock';
import { RateLimiter } from '../src/rateLimiter';

function manualClock(start: number): Clock & { advance(ms: number): void } {
  let time = start;
  return { now: () => time, advance: (ms) => void (time += ms) };
}

afterEach(() => void vi.useRealTimers());

test('allows limit requests, then rejects', () => {
  const limiter = new RateLimiter({ limit: 2, windowMs: 1000 }, manualClock(1_000_000));
  expect(limiter.remaining('a')).toBe(2);
  expect(limiter.tryAcquire('a')).toBe(true);
  expect(limiter.remaining('a')).toBe(1);
  expect(limiter.tryAcquire('a')).toBe(true);
  expect(limiter.tryAcquire('a')).toBe(false);
  expect(limiter.remaining('a')).toBe(0);
});

test('a request exactly windowMs old still counts', () => {
  const clock = manualClock(1_000_000);
  const limiter = new RateLimiter({ limit: 1, windowMs: 1000 }, clock);
  limiter.tryAcquire('a');
  clock.advance(1000);
  expect(limiter.remaining('a')).toBe(0);
  expect(limiter.tryAcquire('a')).toBe(false);
  clock.advance(1);
  expect(limiter.remaining('a')).toBe(1);
  expect(limiter.tryAcquire('a')).toBe(true);
});

test('the window slides: old requests drop out one by one', () => {
  const clock = manualClock(1_000_000);
  const limiter = new RateLimiter({ limit: 2, windowMs: 1000 }, clock);
  limiter.tryAcquire('a');
  clock.advance(600);
  limiter.tryAcquire('a');
  clock.advance(401);
  expect(limiter.remaining('a')).toBe(1);
  clock.advance(600);
  expect(limiter.remaining('a')).toBe(2);
});

test('rejected requests and remaining() are not counted', () => {
  const clock = manualClock(1_000_000);
  const limiter = new RateLimiter({ limit: 1, windowMs: 1000 }, clock);
  limiter.remaining('a');
  expect(limiter.tryAcquire('a')).toBe(true);
  clock.advance(900);
  expect(limiter.tryAcquire('a')).toBe(false);
  clock.advance(101);
  expect(limiter.tryAcquire('a')).toBe(true);
});

test('each key has its own count, and any string is a key', () => {
  const limiter = new RateLimiter({ limit: 1, windowMs: 1000 }, manualClock(1_000_000));
  for (const key of ['a', 'A', '', ' ', '__proto__', 'constructor']) {
    expect(limiter.tryAcquire(key)).toBe(true);
    expect(limiter.tryAcquire(key)).toBe(false);
  }
});

test.each([0, -1, 1.5, NaN, Infinity])('rejects %s as limit or windowMs', (bad) => {
  expect(() => new RateLimiter({ limit: bad, windowMs: 1000 })).toThrow(RangeError);
  expect(() => new RateLimiter({ limit: 1, windowMs: bad })).toThrow(RangeError);
});

test('uses the system clock by default', () => {
  vi.useFakeTimers();
  const limiter = new RateLimiter({ limit: 1, windowMs: 1000 });
  limiter.tryAcquire('a');
  vi.advanceTimersByTime(1001);
  expect(limiter.tryAcquire('a')).toBe(true);
});
