import { describe, expect, test, vi, afterEach } from 'vitest';
import { createRateLimiter } from '../src/index';

function clock(start = 0) {
  let time = start;
  return { now: () => time, set: (value: number) => (time = value) };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('SPEC: at most `limit` requests per key in any `windowMs` period', () => {
  test('rejects the request after `limit` requests inside the window', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('keys have independent limits', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('a').allowed).toBe(true);
    expect(limiter.tryAcquire('a').allowed).toBe(false);
    expect(limiter.tryAcquire('b').allowed).toBe(true);
  });
});

describe('SPEC: true sliding window (no fixed-window edge burst)', () => {
  test('a double burst at the window edge is rejected', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(900);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    // Fixed window would reset at 1000 and allow two more; sliding window must not.
    c.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    c.set(1899);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('capacity returns gradually as individual requests age out', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(0);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(500);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(999);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    // Only the request made at t=0 has expired at t=1000; one slot frees up.
    c.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });
});

describe('SPEC: a request stops counting exactly `windowMs` after it was made', () => {
  test('still counts at windowMs - 1 and stops counting at windowMs', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    c.set(0);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(999);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    c.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('SPEC: rejected requests do not count against the limit', () => {
  test('a rejected request does not extend the block', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    c.set(0);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(500);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    c.set(999);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    // If the rejections at 500/999 had been counted, this would still be blocked until 1500.
    c.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('SPEC: tryAcquire reports allowed, remaining and retryAfterMs', () => {
  test('remaining counts down on allowed requests and is 0 when rejected', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({
      allowed: false,
      remaining: 0,
      retryAfterMs: 1000,
    });
  });

  test('retryAfterMs is the time until the oldest accepted request expires', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    c.set(0);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(300);
    expect(limiter.tryAcquire('k').retryAfterMs).toBe(700);
  });

  test('retryAfterMs points at the oldest request when several are in the window', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(0);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(400);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(500);
    const rejected = limiter.tryAcquire('k');
    expect(rejected.allowed).toBe(false);
    expect(rejected.retryAfterMs).toBe(500);
    // Waiting exactly retryAfterMs frees a slot.
    c.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('SPEC: default clock is Date.now', () => {
  test('uses Date.now when no `now` option is given', () => {
    const spy = vi.spyOn(Date, 'now');
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000 });
    spy.mockReturnValue(10_000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    spy.mockReturnValue(10_999);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    spy.mockReturnValue(11_000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('SPEC: invalid options throw RangeError', () => {
  const bad = (opts: Record<string, unknown>) =>
    expect(() => createRateLimiter({ limit: 1, windowMs: 1000, ...opts } as never)).toThrow(
      RangeError,
    );

  test.each([0, -1, 1.5, NaN, Infinity])('limit %p is rejected', (limit) => {
    bad({ limit });
  });

  test.each([0, -1, NaN, Infinity])('windowMs %p is rejected', (windowMs) => {
    bad({ windowMs });
  });

  test('non-function now is rejected', () => {
    bad({ now: 123 });
  });

  test('valid options do not throw', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 0.5 })).not.toThrow();
  });
});
