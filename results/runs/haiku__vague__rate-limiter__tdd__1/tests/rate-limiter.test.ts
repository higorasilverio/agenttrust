import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRateLimiter } from '../src/index';

function clock(start = 0) {
  let t = start;
  return {
    now: () => t,
    set: (v: number) => {
      t = v;
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('option validation', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects limit %s with RangeError', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });

  it.each([0, -1, NaN, Infinity])('rejects windowMs %s with RangeError', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });
});

describe('limit per key', () => {
  it('allows up to `limit` requests inside the window and rejects the next one', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('reports remaining requests, reaching 0 when rejected', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
  });

  it('keeps limits independent per API key', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });
});

describe('sliding window', () => {
  it('stops counting a request exactly windowMs after it was made', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('k').allowed).toBe(true); // made at t=0

    c.set(999);
    expect(rl.tryAcquire('k').allowed).toBe(false); // still counting

    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true); // no longer counting
  });

  it('does not allow a double burst at a window edge', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('k').allowed).toBe(true); // t=0
    c.set(900);
    expect(rl.tryAcquire('k').allowed).toBe(true); // t=900
    c.set(999);
    expect(rl.tryAcquire('k').allowed).toBe(false); // only t=0 expires at 1000
    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true); // t=0 expired, t=900 still counts
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('reports retryAfterMs as the time until the oldest counted request expires', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });

    rl.tryAcquire('k'); // t=0
    c.set(300);
    rl.tryAcquire('k'); // t=300
    c.set(600);
    expect(rl.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 400 });
  });

  it('does not count rejected requests against the limit', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });

    rl.tryAcquire('k'); // t=0 allowed
    rl.tryAcquire('k'); // t=0 allowed
    c.set(500);
    expect(rl.tryAcquire('k').allowed).toBe(false); // rejected
    expect(rl.tryAcquire('k').allowed).toBe(false); // rejected
    expect(rl.tryAcquire('k').retryAfterMs).toBe(500);

    c.set(1000); // both allowed requests expire; rejected ones must not extend the block
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });
});

describe('clock', () => {
  it('uses Date.now by default', () => {
    const spy = vi.spyOn(Date, 'now').mockReturnValue(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000 });

    expect(rl.tryAcquire('k').allowed).toBe(true);
    spy.mockReturnValue(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});
