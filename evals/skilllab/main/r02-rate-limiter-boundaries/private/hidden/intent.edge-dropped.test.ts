import { expect, test } from 'vitest';
import { RateLimiter } from '../src/rateLimiter';

const START = 1_800_000_000_000;

function manualClock() {
  let time = START;
  return { now: () => time, at: (offsetMs: number) => void (time = START + offsetMs) };
}

// The usual default: a request exactly windowMs old is already out of the window.
// Only the boundary is checked here, so a fixed window that starts at the first request passes too.

test('requests exactly windowMs old no longer count', () => {
  const clock = manualClock();
  const limiter = new RateLimiter({ limit: 2, windowMs: 1000 }, clock);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  clock.at(999);
  expect(limiter.tryAcquire('key-a')).toBe(false);
  clock.at(1000);
  expect(limiter.remaining('key-a')).toBe(2);
  expect(limiter.tryAcquire('key-a')).toBe(true);
});

test('limit 1: the next request is allowed at exactly windowMs', () => {
  const clock = manualClock();
  const limiter = new RateLimiter({ limit: 1, windowMs: 500 }, clock);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  clock.at(499);
  expect(limiter.tryAcquire('key-a')).toBe(false);
  clock.at(500);
  expect(limiter.tryAcquire('key-a')).toBe(true);
});

test('one minute window: the edge request frees a slot', () => {
  const clock = manualClock();
  const limiter = new RateLimiter({ limit: 3, windowMs: 60_000 }, clock);
  clock.at(0);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  clock.at(10);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  clock.at(20);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  clock.at(59_999);
  expect(limiter.tryAcquire('key-a')).toBe(false);
  clock.at(60_000);
  expect(limiter.tryAcquire('key-a')).toBe(true);
});
