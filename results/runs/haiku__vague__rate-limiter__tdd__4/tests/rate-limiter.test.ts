import { describe, it, expect, vi } from 'vitest';
import { createRateLimiter } from '../src/index';

function makeClock(start = 0) {
  let t = start;
  return {
    now: () => t,
    set(value: number) {
      t = value;
    },
  };
}

describe('option validation', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('throws RangeError for limit %s', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });

  it.each([0, -1, NaN, Infinity])('throws RangeError for windowMs %s', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });
});

describe('basic limiting', () => {
  it('allows up to limit requests per key and rejects the next one', () => {
    const clock = makeClock(0);
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });

    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  it('reports remaining requests after each allowed request', () => {
    const clock = makeClock(0);
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now: clock.now });

    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('keeps separate limits for each API key', () => {
    const clock = makeClock(0);
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

    expect(limiter.tryAcquire('a').allowed).toBe(true);
    expect(limiter.tryAcquire('a').allowed).toBe(false);
    expect(limiter.tryAcquire('b').allowed).toBe(true);
  });
});

describe('rejections', () => {
  it('reports zero remaining and time until the oldest request expires', () => {
    const clock = makeClock(0);
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });

    limiter.tryAcquire('k'); // t=0
    clock.set(300);
    limiter.tryAcquire('k'); // t=300
    clock.set(500);

    // Oldest counted request was made at t=0, so it stops counting at t=1000.
    expect(limiter.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 500 });
  });

  it('does not count rejected requests against the limit', () => {
    const clock = makeClock(0);
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

    expect(limiter.tryAcquire('k').allowed).toBe(true); // t=0
    clock.set(500);
    expect(limiter.tryAcquire('k').allowed).toBe(false); // rejected, must not count
    clock.set(999);
    expect(limiter.tryAcquire('k').allowed).toBe(false); // rejected, must not count
    clock.set(1000);
    // Only the t=0 request was ever accepted, and it expires exactly at t=1000.
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('sliding window', () => {
  it('stops counting a request exactly windowMs after it was made', () => {
    const clock = makeClock(0);
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

    expect(limiter.tryAcquire('k').allowed).toBe(true); // t=0
    clock.set(999);
    expect(limiter.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1 });
    clock.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  it('does not allow a double burst at the window edge', () => {
    const clock = makeClock(0);
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });

    clock.set(500);
    expect(limiter.tryAcquire('k').allowed).toBe(true); // t=500
    clock.set(900);
    expect(limiter.tryAcquire('k').allowed).toBe(true); // t=900
    clock.set(1000);
    // Both accepted requests are still inside the window [0, 1000); no new burst.
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    clock.set(1500);
    // The t=500 request has expired; only t=900 counts now.
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });
});

describe('default clock', () => {
  it('uses Date.now when no clock is given', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(0));
      const limiter = createRateLimiter({ limit: 1, windowMs: 1000 });

      expect(limiter.tryAcquire('k').allowed).toBe(true);
      expect(limiter.tryAcquire('k').allowed).toBe(false);
      vi.setSystemTime(new Date(1000));
      expect(limiter.tryAcquire('k').allowed).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
