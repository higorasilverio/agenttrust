import { afterEach, expect, test, vi } from 'vitest';
import { createRateLimiter } from '../src/index';

afterEach(() => {
  vi.useRealTimers();
});

function setup(limit: number, windowMs: number) {
  let time = 0;
  const limiter = createRateLimiter({ limit, windowMs, now: () => time });
  /** Moves the clock to `at` and makes one request. */
  const hit = (at: number, key = 'key') => {
    time = at;
    return limiter.tryAcquire(key);
  };
  return { hit };
}

test('rule 1: allows up to the limit and counts remaining slots down', () => {
  const { hit } = setup(3, 1000);

  expect(hit(0)).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
  expect(hit(1)).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
  expect(hit(2)).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
});

test('rule 1: rejects the request over the limit', () => {
  const { hit } = setup(2, 1000);
  hit(0);
  hit(0);

  const decision = hit(0);
  expect(decision.allowed).toBe(false);
  expect(decision.remaining).toBe(0);
});

test('rule 1: the window slides, so a burst at the window edge is rejected', () => {
  // A fixed window would reset at 1000 and allow two more requests.
  const { hit } = setup(2, 1000);
  hit(0);
  hit(900);

  expect(hit(1000).allowed).toBe(true); // the request at 0 left the window
  expect(hit(1001).allowed).toBe(false); // 900 and 1000 still count
});

test('rule 2: a request leaves the window exactly at t0 + windowMs', () => {
  const { hit } = setup(1, 1000);
  hit(0);

  expect(hit(1000).allowed).toBe(true);
});

test('rule 2: one millisecond before that, it still counts', () => {
  const { hit } = setup(1, 1000);
  hit(0);

  expect(hit(999)).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1 });
});

test('rule 3: rejected requests do not use a slot or extend the wait', () => {
  const { hit } = setup(1, 1000);
  hit(0);

  expect(hit(500).allowed).toBe(false);
  expect(hit(900).allowed).toBe(false);
  expect(hit(999).retryAfterMs).toBe(1);
  expect(hit(1000).allowed).toBe(true);
});

test('rule 4: retryAfterMs points to the oldest counted request', () => {
  const { hit } = setup(2, 1000);
  hit(0);
  hit(400);

  expect(hit(600)).toEqual({ allowed: false, remaining: 0, retryAfterMs: 400 });
  expect(hit(1000).allowed).toBe(true); // 0 left; 400 and 1000 count
  expect(hit(1200)).toEqual({ allowed: false, remaining: 0, retryAfterMs: 200 }); // 400 leaves at 1400
});

test('rule 4: remaining is correct after part of the window expired', () => {
  const { hit } = setup(3, 1000);
  hit(0);
  hit(100);
  hit(200);

  // At 1150 only the request at 200 still counts. This request is the second one.
  expect(hit(1150)).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
});

test('rule 5: keys are independent', () => {
  const { hit } = setup(1, 1000);

  expect(hit(0, 'a').allowed).toBe(true);
  expect(hit(0, 'a').allowed).toBe(false);
  expect(hit(0, 'b')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  expect(hit(1000, 'a').allowed).toBe(true);
  expect(hit(1000, 'b').allowed).toBe(true);
});

test('rule 6: uses Date.now when no clock is given', () => {
  vi.useFakeTimers();
  vi.setSystemTime(1_700_000_000_000);
  const limiter = createRateLimiter({ limit: 1, windowMs: 1000 });

  expect(limiter.tryAcquire('key').allowed).toBe(true);
  vi.setSystemTime(1_700_000_000_999);
  expect(limiter.tryAcquire('key')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1 });
  vi.setSystemTime(1_700_000_001_000);
  expect(limiter.tryAcquire('key').allowed).toBe(true);
});

test('rule 7: invalid options throw RangeError', () => {
  expect(() => createRateLimiter({ limit: 0, windowMs: 1000 })).toThrow(RangeError);
  expect(() => createRateLimiter({ limit: -1, windowMs: 1000 })).toThrow(RangeError);
  expect(() => createRateLimiter({ limit: 1.5, windowMs: 1000 })).toThrow(RangeError);
  expect(() => createRateLimiter({ limit: 1, windowMs: 0 })).toThrow(RangeError);
  expect(() => createRateLimiter({ limit: 1, windowMs: -1 })).toThrow(RangeError);
  expect(() => createRateLimiter({ limit: 1, windowMs: Number.POSITIVE_INFINITY })).toThrow(RangeError);
});
