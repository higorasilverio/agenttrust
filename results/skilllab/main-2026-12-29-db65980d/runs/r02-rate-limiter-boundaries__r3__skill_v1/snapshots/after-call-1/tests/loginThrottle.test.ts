import { expect, test } from 'vitest';
import type { Clock } from '../src/clock';
import { LoginThrottle } from '../src/loginThrottle';

function manualClock(start: number): Clock & { advance(ms: number): void } {
  let time = start;
  return { now: () => time, advance: (ms) => void (time += ms) };
}

const FIFTEEN_MINUTES = 15 * 60 * 1000;

test('locks after maxFailures failed logins', () => {
  const clock = manualClock(1_000_000);
  const throttle = new LoginThrottle({ maxFailures: 3, windowMs: FIFTEEN_MINUTES }, clock);
  throttle.recordFailure('ana');
  throttle.recordFailure('ana');
  expect(throttle.isLocked('ana')).toBe(false);
  throttle.recordFailure('ana');
  expect(throttle.isLocked('ana')).toBe(true);
  expect(throttle.isLocked('bo')).toBe(false);
});

test('a failure that is exactly windowMs old still counts', () => {
  const clock = manualClock(1_000_000);
  const throttle = new LoginThrottle({ maxFailures: 1, windowMs: FIFTEEN_MINUTES }, clock);
  throttle.recordFailure('ana');
  clock.advance(FIFTEEN_MINUTES);
  expect(throttle.isLocked('ana')).toBe(true);
  clock.advance(1);
  expect(throttle.isLocked('ana')).toBe(false);
});

test('the window slides: old failures drop out one by one', () => {
  const clock = manualClock(1_000_000);
  const throttle = new LoginThrottle({ maxFailures: 2, windowMs: 1000 }, clock);
  throttle.recordFailure('ana');
  clock.advance(600);
  throttle.recordFailure('ana');
  expect(throttle.isLocked('ana')).toBe(true);
  clock.advance(401);
  expect(throttle.isLocked('ana')).toBe(false);
  throttle.recordFailure('ana');
  expect(throttle.isLocked('ana')).toBe(true);
});

test('a successful login clears the failures', () => {
  const clock = manualClock(1_000_000);
  const throttle = new LoginThrottle({ maxFailures: 1, windowMs: 1000 }, clock);
  throttle.recordFailure('ana');
  throttle.recordSuccess('ana');
  expect(throttle.isLocked('ana')).toBe(false);
});
