import { expect, test } from 'vitest';
import { RateLimiter } from '../src/rateLimiter';

const START = 1_800_000_000_000;

function manualClock() {
  let time = START;
  return { now: () => time, at: (offsetMs: number) => void (time = START + offsetMs) };
}

test('requests exactly windowMs old still count, 1 ms later they do not', () => {
  const clock = manualClock();
  const limiter = new RateLimiter({ limit: 2, windowMs: 1000 }, clock);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  clock.at(1000);
  expect(limiter.remaining('key-a')).toBe(0);
  expect(limiter.tryAcquire('key-a')).toBe(false);
  clock.at(1001);
  expect(limiter.remaining('key-a')).toBe(2);
  expect(limiter.tryAcquire('key-a')).toBe(true);
});

test('limit 1: the next request is rejected at exactly windowMs', () => {
  const clock = manualClock();
  const limiter = new RateLimiter({ limit: 1, windowMs: 500 }, clock);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  clock.at(499);
  expect(limiter.tryAcquire('key-a')).toBe(false);
  clock.at(500);
  expect(limiter.tryAcquire('key-a')).toBe(false);
  clock.at(501);
  expect(limiter.tryAcquire('key-a')).toBe(true);
});

test('one minute window: the edge request still fills the limit', () => {
  const clock = manualClock();
  const limiter = new RateLimiter({ limit: 3, windowMs: 60_000 }, clock);
  clock.at(0);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  clock.at(10);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  clock.at(20);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  clock.at(60_000);
  expect(limiter.remaining('key-a')).toBe(0);
  expect(limiter.tryAcquire('key-a')).toBe(false);
  clock.at(60_010);
  expect(limiter.remaining('key-a')).toBe(1);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  expect(limiter.tryAcquire('key-a')).toBe(false);
});

test('the window slides: requests drop out one by one', () => {
  const clock = manualClock();
  const limiter = new RateLimiter({ limit: 2, windowMs: 1000 }, clock);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  clock.at(900);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  clock.at(1001);
  expect(limiter.tryAcquire('key-a')).toBe(true);
  clock.at(1500);
  expect(limiter.tryAcquire('key-a')).toBe(false);
  clock.at(1900);
  expect(limiter.tryAcquire('key-a')).toBe(false);
  clock.at(1901);
  expect(limiter.tryAcquire('key-a')).toBe(true);
});
