import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

function clock(start = 0) {
  let t = start;
  return {
    now: () => t,
    set: (value: number) => {
      t = value;
    },
  };
}

describe('createRateLimiter: fixed number of requests per window', () => {
  it('allows up to `limit` requests for a key', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('reports remaining requests after each allowed request', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('reports retryAfterMs as the time until the oldest request leaves the window', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(0);
    rl.tryAcquire('k');
    c.set(300);
    rl.tryAcquire('k');
    c.set(500);
    expect(rl.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 500 });
  });
});

describe('createRateLimiter: sliding window', () => {
  it('stops counting a request exactly windowMs after it was made', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    c.set(0);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('does not allow a double burst at the window edge', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(0);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(600);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    c.set(1000);
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    c.set(1100);
    expect(rl.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 500 });
  });
});

describe('createRateLimiter: rejected requests', () => {
  it('do not count against the limit', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(0);
    rl.tryAcquire('k');
    c.set(100);
    rl.tryAcquire('k');
    c.set(200);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    c.set(1000);
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    c.set(1099);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });
});

describe('createRateLimiter: keys', () => {
  it('tracks each API key independently', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });
});

describe('createRateLimiter: clock', () => {
  it('uses Date.now when no clock is given', () => {
    const realNow = Date.now;
    let t = 5000;
    Date.now = () => t;
    try {
      const rl = createRateLimiter({ limit: 1, windowMs: 1000 });
      expect(rl.tryAcquire('k').allowed).toBe(true);
      t = 5999;
      expect(rl.tryAcquire('k').allowed).toBe(false);
      t = 6000;
      expect(rl.tryAcquire('k').allowed).toBe(true);
    } finally {
      Date.now = realNow;
    }
  });
});

describe('createRateLimiter: invalid options', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects limit %s with RangeError', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });

  it.each([0, -1, NaN, Infinity])('rejects windowMs %s with RangeError', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });
});
