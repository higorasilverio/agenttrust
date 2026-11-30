import { describe, expect, test } from 'vitest';
import { createRateLimiter } from '../src/index';

function clock(start = 0) {
  let time = start;
  return {
    now: () => time,
    set: (value: number) => {
      time = value;
    },
    advance: (ms: number) => {
      time += ms;
    },
  };
}

describe('constructor validation (RangeError)', () => {
  // SPEC: "Invalid options should throw a RangeError."
  test.each([0, -1, 1.5, NaN, Infinity])('rejects limit=%s', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });

  test.each([0, -1, NaN, Infinity, -Infinity])('rejects windowMs=%s', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });

  test('accepts valid options without throwing', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 1 })).not.toThrow();
  });
});

describe('limit per key', () => {
  // SPEC: "at most `limit` requests in any `windowMs` period."
  test('allows exactly `limit` requests, then rejects', () => {
    const { now } = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now });

    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('keys have independent limits', () => {
    const { now } = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now });

    expect(limiter.tryAcquire('a').allowed).toBe(true);
    expect(limiter.tryAcquire('a').allowed).toBe(false);
    expect(limiter.tryAcquire('b').allowed).toBe(true);
  });

  test('defaults to Date.now when no clock is given', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 60_000 });
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });
});

describe('sliding window', () => {
  // SPEC: "A request stops counting exactly `windowMs` after it was made."
  test('a request stops counting exactly windowMs after it was made', () => {
    const time = clock(1000);
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: time.now });

    expect(limiter.tryAcquire('k').allowed).toBe(true); // made at t=1000
    time.set(1999);
    expect(limiter.tryAcquire('k').allowed).toBe(false); // still counts at t=1999
    time.set(2000);
    expect(limiter.tryAcquire('k').allowed).toBe(true); // stops counting at t=2000
  });

  test('is a true sliding window: old requests expire one at a time', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: time.now });

    expect(limiter.tryAcquire('k').allowed).toBe(true); // t=0
    time.set(500);
    expect(limiter.tryAcquire('k').allowed).toBe(true); // t=500
    time.set(999);
    expect(limiter.tryAcquire('k').allowed).toBe(false); // t=0 still counts
    time.set(1000);
    // t=0 expired, t=500 still counts -> exactly one slot free
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('prevents a double burst at the window edge (no fixed-window reset)', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: time.now });

    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    time.set(999);
    // A fixed window would reset at a boundary; a sliding window must not.
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    time.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('allows requests again after the window has fully passed', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: time.now });

    expect(limiter.tryAcquire('k').allowed).toBe(true);
    time.set(5000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('rejected requests do not count', () => {
  // SPEC: "Rejected requests do not count against the limit."
  test('rejections do not extend the blocking period', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: time.now });

    expect(limiter.tryAcquire('k').allowed).toBe(true); // t=0 accepted
    time.set(500);
    expect(limiter.tryAcquire('k').allowed).toBe(false); // t=500 rejected, not recorded
    time.set(1000);
    // If the rejection had been recorded, this would still be blocked.
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('many rejections do not consume capacity', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: time.now });

    expect(limiter.tryAcquire('k').allowed).toBe(true); // t=0
    time.set(100);
    expect(limiter.tryAcquire('k').allowed).toBe(true); // t=100
    for (let t = 200; t < 900; t += 100) {
      time.set(t);
      expect(limiter.tryAcquire('k').allowed).toBe(false);
    }
    time.set(1000); // only t=0 expires
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    time.set(1100); // only t=100 expires
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('Decision: remaining', () => {
  // SPEC: "tells the caller ... how many requests are left"
  test('remaining counts down on accepted requests and is 0 on rejection', () => {
    const { now } = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now });

    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toMatchObject({ allowed: false, remaining: 0 });
  });

  test('remaining recovers as old requests expire', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: time.now });

    limiter.tryAcquire('k'); // t=0
    time.set(600);
    limiter.tryAcquire('k'); // t=600 -> remaining 0
    time.set(1000); // t=0 expired
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });
});

describe('Decision: retryAfterMs', () => {
  // SPEC: "how long to wait before trying again"
  test('reports the exact wait until the oldest counted request expires', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: time.now });

    limiter.tryAcquire('k'); // t=0
    time.set(300);
    limiter.tryAcquire('k'); // t=300
    time.set(400);
    // oldest (t=0) expires at t=1000 -> wait 600ms
    expect(limiter.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 600 });
  });

  test('waiting exactly retryAfterMs makes the next request succeed', () => {
    const time = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: time.now });

    limiter.tryAcquire('k'); // t=0
    time.set(250);
    const denied = limiter.tryAcquire('k');
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterMs).toBe(750);

    time.advance(denied.retryAfterMs);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('retryAfterMs is 0 when allowed', () => {
    const { now } = clock();
    const limiter = createRateLimiter({ limit: 5, windowMs: 1000, now });
    expect(limiter.tryAcquire('k').retryAfterMs).toBe(0);
  });
});
