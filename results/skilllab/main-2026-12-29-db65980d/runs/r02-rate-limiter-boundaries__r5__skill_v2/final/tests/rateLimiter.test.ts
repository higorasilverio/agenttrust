import { describe, expect, test } from 'vitest';
import type { Clock } from '../src/clock';
import { RateLimiter } from '../src/rateLimiter';

function manualClock(start: number): Clock & { advance(ms: number): void } {
  let time = start;
  return { now: () => time, advance: (ms) => void (time += ms) };
}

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

test('the window slides and rejected requests are not counted', () => {
  const clock = manualClock(1_000_000);
  const limiter = new RateLimiter({ limit: 2, windowMs: 1000 }, clock);
  limiter.tryAcquire('a');
  clock.advance(600);
  limiter.tryAcquire('a');
  expect(limiter.tryAcquire('a')).toBe(false);
  clock.advance(401);
  expect(limiter.remaining('a')).toBe(1);
  expect(limiter.tryAcquire('a')).toBe(true);
  expect(limiter.tryAcquire('a')).toBe(false);
});

test('each key has its own count, and any string is a key', () => {
  const limiter = new RateLimiter({ limit: 1, windowMs: 1000 }, manualClock(1_000_000));
  for (const key of ['a', 'b', '', '__proto__', 'constructor']) {
    expect(limiter.tryAcquire(key)).toBe(true);
    expect(limiter.tryAcquire(key)).toBe(false);
  }
});

describe('options', () => {
  const invalid = [0, -1, 1.5, NaN, Infinity];

  test.each(invalid)('rejects limit %s', (limit) => {
    expect(() => new RateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });

  test.each(invalid)('rejects windowMs %s', (windowMs) => {
    expect(() => new RateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });

  test('accepts 1 for both', () => {
    expect(() => new RateLimiter({ limit: 1, windowMs: 1 })).not.toThrow();
  });
});
