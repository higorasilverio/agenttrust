import { describe, expect, test } from 'vitest';
import type { Clock } from '../src/clock';
import { RateLimiter } from '../src/rateLimiter';

function manualClock(start: number): Clock & { advance(ms: number): void } {
  let time = start;
  return { now: () => time, advance: (ms) => void (time += ms) };
}

function setup(limit: number, windowMs = 1000) {
  const clock = manualClock(1_000_000);
  return { clock, limiter: new RateLimiter({ limit, windowMs }, clock) };
}

test('allows limit requests, then rejects', () => {
  const { limiter } = setup(2);
  expect(limiter.tryAcquire('a')).toBe(true);
  expect(limiter.tryAcquire('a')).toBe(true);
  expect(limiter.tryAcquire('a')).toBe(false);
  expect(limiter.remaining('a')).toBe(0);
});

test('a request exactly windowMs old still counts', () => {
  const { clock, limiter } = setup(1);
  limiter.tryAcquire('a');
  clock.advance(1000);
  expect(limiter.remaining('a')).toBe(0);
  expect(limiter.tryAcquire('a')).toBe(false);
  clock.advance(1);
  expect(limiter.remaining('a')).toBe(1);
  expect(limiter.tryAcquire('a')).toBe(true);
});

test('the window slides', () => {
  const { clock, limiter } = setup(2);
  limiter.tryAcquire('a');
  clock.advance(600);
  limiter.tryAcquire('a');
  clock.advance(401);
  expect(limiter.remaining('a')).toBe(1);
});

test('rejected requests are not counted', () => {
  const { clock, limiter } = setup(1);
  limiter.tryAcquire('a');
  clock.advance(500);
  expect(limiter.tryAcquire('a')).toBe(false);
  clock.advance(501);
  expect(limiter.tryAcquire('a')).toBe(true);
});

test('remaining does not count as a request', () => {
  const { limiter } = setup(1);
  expect(limiter.remaining('a')).toBe(1);
  expect(limiter.remaining('a')).toBe(1);
  expect(limiter.tryAcquire('a')).toBe(true);
});

test('each key has its own count, including unusual strings', () => {
  const { limiter } = setup(1);
  for (const key of ['a', 'A', '', '__proto__', 'constructor']) {
    expect(limiter.tryAcquire(key)).toBe(true);
    expect(limiter.tryAcquire(key)).toBe(false);
  }
});

describe('options validation', () => {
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
