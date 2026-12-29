import { afterEach, expect, test, vi } from 'vitest';
import { RateLimiter } from '../src/rateLimiter';

const START = 1_800_000_000_000;

function manualClock() {
  let time = START;
  return { now: () => time, at: (offsetMs: number) => void (time = START + offsetMs) };
}

afterEach(() => {
  vi.useRealTimers();
});

test('allows limit requests at the same moment, then rejects', () => {
  const clock = manualClock();
  const limiter = new RateLimiter({ limit: 3, windowMs: 1000 }, clock);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  expect(limiter.tryAcquire('key-a')).toBe(false);
  expect(limiter.tryAcquire('key-a')).toBe(false);
});

test('each key has its own count', () => {
  const clock = manualClock();
  const limiter = new RateLimiter({ limit: 1, windowMs: 1000 }, clock);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  expect(limiter.tryAcquire('key-b')).toBe(true);
  expect(limiter.tryAcquire('key-a')).toBe(false);
  expect(limiter.tryAcquire('key-b')).toBe(false);
  expect(limiter.tryAcquire('')).toBe(true);
});

test('a request strictly inside the window still counts', () => {
  const clock = manualClock();
  const limiter = new RateLimiter({ limit: 1, windowMs: 1000 }, clock);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  clock.at(1);
  expect(limiter.tryAcquire('key-a')).toBe(false);
  clock.at(999);
  expect(limiter.tryAcquire('key-a')).toBe(false);
});

test('a request older than the window does not count any more', () => {
  const clock = manualClock();
  const limiter = new RateLimiter({ limit: 1, windowMs: 1000 }, clock);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  clock.at(1001);
  expect(limiter.tryAcquire('key-a')).toBe(true);
});

test('a rejected request is not counted', () => {
  const clock = manualClock();
  const limiter = new RateLimiter({ limit: 1, windowMs: 1000 }, clock);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  clock.at(500);
  expect(limiter.tryAcquire('key-a')).toBe(false);
  clock.at(900);
  expect(limiter.tryAcquire('key-a')).toBe(false);
  clock.at(1001);
  expect(limiter.tryAcquire('key-a')).toBe(true);
});

test('long after the window the key has its full limit again', () => {
  const clock = manualClock();
  const limiter = new RateLimiter({ limit: 2, windowMs: 1000 }, clock);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  expect(limiter.tryAcquire('key-a')).toBe(false);
  clock.at(5000);
  expect(limiter.remaining('key-a')).toBe(2);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  expect(limiter.tryAcquire('key-a')).toBe(false);
});

test('remaining counts down and does not use up a request', () => {
  const clock = manualClock();
  const limiter = new RateLimiter({ limit: 3, windowMs: 60_000 }, clock);
  expect(limiter.remaining('key-a')).toBe(3);
  expect(limiter.remaining('key-a')).toBe(3);
  limiter.tryAcquire('key-a');
  expect(limiter.remaining('key-a')).toBe(2);
  limiter.tryAcquire('key-a');
  limiter.tryAcquire('key-a');
  expect(limiter.remaining('key-a')).toBe(0);
  expect(limiter.tryAcquire('key-a')).toBe(false);
  expect(limiter.remaining('key-a')).toBe(0);
  expect(limiter.remaining('key-b')).toBe(3);
});

test('an invalid limit throws RangeError', () => {
  for (const limit of [0, -1, 1.5, Number.NaN]) {
    expect(() => new RateLimiter({ limit, windowMs: 1000 }, manualClock())).toThrow(RangeError);
  }
});

test('an invalid windowMs throws RangeError', () => {
  for (const windowMs of [0, -5, 0.5, Number.NaN]) {
    expect(() => new RateLimiter({ limit: 2, windowMs }, manualClock())).toThrow(RangeError);
  }
});

test('without a clock argument it uses the system time', () => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
  const limiter = new RateLimiter({ limit: 1, windowMs: 1000 });
  expect(limiter.tryAcquire('key-a')).toBe(true);
  expect(limiter.tryAcquire('key-a')).toBe(false);
  vi.setSystemTime(START + 5000);
  expect(limiter.tryAcquire('key-a')).toBe(true);
});
