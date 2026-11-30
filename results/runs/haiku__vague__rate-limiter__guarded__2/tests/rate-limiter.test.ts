import { describe, expect, test } from 'vitest';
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

describe('SPEC: limit per API key, at most `limit` requests in any `windowMs`', () => {
  test('allows exactly `limit` requests in a window and rejects the next one', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });

    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('rejects further requests while the window stays full', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(999);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    c.set(999);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('keys do not share a limit', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    expect(limiter.tryAcquire('a').allowed).toBe(true);
    expect(limiter.tryAcquire('a').allowed).toBe(false);
    expect(limiter.tryAcquire('b').allowed).toBe(true);
  });

  test('uses Date.now when no clock is given', () => {
    const original = Date.now;
    let time = 10_000;
    Date.now = () => time;
    try {
      const limiter = createRateLimiter({ limit: 1, windowMs: 1000 });
      expect(limiter.tryAcquire('k').allowed).toBe(true);
      expect(limiter.tryAcquire('k').allowed).toBe(false);
      time = 11_000;
      expect(limiter.tryAcquire('k').allowed).toBe(true);
    } finally {
      Date.now = original;
    }
  });
});

describe('SPEC: true sliding window, not fixed window', () => {
  test('a request stops counting exactly windowMs after it was made', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    c.set(100);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(1099);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    c.set(1100);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('does not allow a double burst at the window edge', () => {
    // Fixed window of 1000ms with limit 2 would allow 2 at t=999 and 2 at t=1000.
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });

    c.set(999);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(1000);
    // Both requests were made at t=999 and still count until t=1999.
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('frees one slot at a time as individual requests expire', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });

    c.set(0);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(500);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(900);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    c.set(1000); // request at t=0 expires; request at t=500 still counts
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    c.set(1500); // request at t=500 expires
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('SPEC: rejected requests do not count against the limit', () => {
  test('rejected requests are not recorded, so they do not extend the wait', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    c.set(0);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(500);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    c.set(500);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    // Rejections at 500 must not push the slot back: it frees at 1000, not 1500.
    c.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('rejected requests do not reduce remaining after the window frees up', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });

    c.set(0);
    limiter.tryAcquire('k');
    c.set(0);
    limiter.tryAcquire('k');
    c.set(100);
    limiter.tryAcquire('k'); // rejected
    limiter.tryAcquire('k'); // rejected
    c.set(1000);
    const d = limiter.tryAcquire('k');
    expect(d.allowed).toBe(true);
    expect(d.remaining).toBe(1);
  });
});

describe('SPEC: tryAcquire returns allowed, remaining, retryAfterMs', () => {
  test('remaining counts down from limit - 1 to 0 on allowed requests', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });

    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  test('rejected decision has remaining 0 and retryAfterMs until the oldest request expires', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });

    c.set(0);
    limiter.tryAcquire('k');
    c.set(300);
    limiter.tryAcquire('k');
    c.set(400);
    expect(limiter.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 600 });
  });

  test('retryAfterMs is accurate: waiting that long makes the next request allowed', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    c.set(200);
    limiter.tryAcquire('k');
    c.set(450);
    const denied = limiter.tryAcquire('k');
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterMs).toBe(750);

    c.set(450 + denied.retryAfterMs - 1);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    c.set(450 + denied.retryAfterMs);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('SPEC: invalid options throw RangeError', () => {
  const c = clock();

  test.each([
    ['limit 0', { limit: 0, windowMs: 1000 }],
    ['negative limit', { limit: -1, windowMs: 1000 }],
    ['non-integer limit', { limit: 1.5, windowMs: 1000 }],
    ['NaN limit', { limit: Number.NaN, windowMs: 1000 }],
    ['Infinity limit', { limit: Number.POSITIVE_INFINITY, windowMs: 1000 }],
    ['windowMs 0', { limit: 1, windowMs: 0 }],
    ['negative windowMs', { limit: 1, windowMs: -5 }],
    ['NaN windowMs', { limit: 1, windowMs: Number.NaN }],
    ['Infinity windowMs', { limit: 1, windowMs: Number.POSITIVE_INFINITY }],
  ])('throws RangeError for %s', (_name, options) => {
    expect(() => createRateLimiter({ ...options, now: c.now })).toThrow(RangeError);
  });

  test('valid options do not throw', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 0.5, now: c.now })).not.toThrow();
  });
});
