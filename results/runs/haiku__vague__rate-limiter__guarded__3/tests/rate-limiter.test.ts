import { afterEach, describe, expect, test, vi } from 'vitest';
import { createRateLimiter } from '../src/index';

function clock(start = 0) {
  let time = start;
  return {
    now: () => time,
    set: (value: number) => {
      time = value;
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('createRateLimiter: sliding window', () => {
  // SPEC: "true sliding window ... no double burst at the window edge"
  test('does not allow a double burst across a fixed window edge', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: time.now });

    time.set(900);
    expect(limiter.tryAcquire('key').allowed).toBe(true);
    expect(limiter.tryAcquire('key').allowed).toBe(true);

    // A fixed window would reset at t=1000. The sliding window still holds the t=900 requests.
    time.set(1000);
    expect(limiter.tryAcquire('key').allowed).toBe(false);
  });

  // SPEC: "A request stops counting exactly windowMs after it was made."
  test('a request still counts one millisecond before windowMs has elapsed', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: time.now });

    expect(limiter.tryAcquire('key').allowed).toBe(true);
    time.set(999);
    expect(limiter.tryAcquire('key').allowed).toBe(false);
  });

  // SPEC: "A request stops counting exactly windowMs after it was made."
  test('a request stops counting exactly windowMs after it was made', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: time.now });

    time.set(250);
    expect(limiter.tryAcquire('key').allowed).toBe(true);
    time.set(1249);
    expect(limiter.tryAcquire('key').allowed).toBe(false);
    time.set(1250);
    expect(limiter.tryAcquire('key').allowed).toBe(true);
  });

  // SPEC: a sliding window frees one slot at a time, as each request ages out.
  test('frees slots one at a time as individual requests age out', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: time.now });

    time.set(0);
    expect(limiter.tryAcquire('key').allowed).toBe(true);
    time.set(400);
    expect(limiter.tryAcquire('key').allowed).toBe(true);

    time.set(500);
    expect(limiter.tryAcquire('key').allowed).toBe(false);

    // t=0 expires at t=1000; t=400 still counts.
    time.set(1000);
    expect(limiter.tryAcquire('key').allowed).toBe(true);
    expect(limiter.tryAcquire('key').allowed).toBe(false);

    // t=400 expires at t=1400.
    time.set(1400);
    expect(limiter.tryAcquire('key').allowed).toBe(true);
  });
});

describe('createRateLimiter: limit enforcement', () => {
  // SPEC: "at most limit requests in any windowMs period"
  test('allows exactly `limit` requests before rejecting', () => {
    const { now } = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now });

    expect(limiter.tryAcquire('key').allowed).toBe(true);
    expect(limiter.tryAcquire('key').allowed).toBe(true);
    expect(limiter.tryAcquire('key').allowed).toBe(true);
    expect(limiter.tryAcquire('key').allowed).toBe(false);
    expect(limiter.tryAcquire('key').allowed).toBe(false);
  });

  // SPEC: "Rejected requests do not count against the limit."
  test('rejected requests do not count against the limit', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: time.now });

    expect(limiter.tryAcquire('key').allowed).toBe(true);
    time.set(500);
    expect(limiter.tryAcquire('key').allowed).toBe(false);
    time.set(600);
    expect(limiter.tryAcquire('key').allowed).toBe(false);

    // Had the rejections at 500 and 600 been recorded, this would still be blocked.
    time.set(1000);
    expect(limiter.tryAcquire('key').allowed).toBe(true);
  });

  test('keys are limited independently', () => {
    const { now } = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now });

    expect(limiter.tryAcquire('a').allowed).toBe(true);
    expect(limiter.tryAcquire('a').allowed).toBe(false);
    expect(limiter.tryAcquire('b').allowed).toBe(true);
    expect(limiter.tryAcquire('b').allowed).toBe(false);
  });

  test('uses Date.now as the clock when none is given', () => {
    const spy = vi.spyOn(Date, 'now').mockReturnValue(10_000);
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000 });

    expect(limiter.tryAcquire('key').allowed).toBe(true);
    expect(limiter.tryAcquire('key').allowed).toBe(false);
    spy.mockReturnValue(11_000);
    expect(limiter.tryAcquire('key').allowed).toBe(true);
  });
});

describe('createRateLimiter: decision fields', () => {
  // SPEC: "tells the caller ... how many requests are left"
  test('remaining counts down from limit on allowed requests and is 0 when rejected', () => {
    const { now } = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now });

    expect(limiter.tryAcquire('key')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(limiter.tryAcquire('key')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(limiter.tryAcquire('key')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    expect(limiter.tryAcquire('key')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
  });

  // SPEC: "how long to wait before trying again"
  test('retryAfterMs is the time until the oldest counted request expires', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: time.now });

    time.set(100);
    limiter.tryAcquire('key');
    time.set(300);
    limiter.tryAcquire('key');

    time.set(400);
    expect(limiter.tryAcquire('key')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 700 });

    // Waiting the advertised time makes the next request succeed.
    time.set(400 + 700);
    expect(limiter.tryAcquire('key').allowed).toBe(true);
  });

  test('retryAfterMs decreases as time passes while rejected', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: time.now });

    limiter.tryAcquire('key');
    time.set(200);
    expect(limiter.tryAcquire('key').retryAfterMs).toBe(800);
    time.set(900);
    expect(limiter.tryAcquire('key').retryAfterMs).toBe(100);
  });
});

describe('createRateLimiter: option validation', () => {
  // SPEC: "Invalid options should throw a RangeError."
  test.each([0, -1, 1.5, NaN, Infinity])('throws RangeError for limit=%s', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });

  test.each([0, -1, NaN, Infinity])('throws RangeError for windowMs=%s', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });

  test('accepts valid options without throwing', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 1 })).not.toThrow();
  });
});
