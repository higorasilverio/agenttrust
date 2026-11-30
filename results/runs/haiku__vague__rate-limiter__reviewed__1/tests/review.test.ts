import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

// Each test maps to one requirement in SPEC.md.
// A manual clock lets us control time exactly.
function clock(start = 0) {
  let t = start;
  return {
    now: () => t,
    set: (v: number) => {
      t = v;
    },
    advance: (d: number) => {
      t += d;
    },
  };
}

describe('SPEC: at most `limit` requests in any `windowMs` period', () => {
  it('allows exactly `limit` requests within one window', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('never allows more than `limit` requests in any window of length windowMs', () => {
    const c = clock();
    const limit = 3;
    const windowMs = 100;
    const rl = createRateLimiter({ limit, windowMs, now: c.now });
    const allowedTimes: number[] = [];
    for (let t = 0; t < 1000; t += 7) {
      c.set(t);
      if (rl.tryAcquire('k').allowed) allowedTimes.push(t);
    }
    // Any window [s, s + windowMs) may contain at most `limit` accepted times.
    for (const s of allowedTimes) {
      const inWindow = allowedTimes.filter((x) => x >= s && x < s + windowMs);
      expect(inWindow.length).toBeLessThanOrEqual(limit);
    }
  });
});

describe('SPEC: true sliding window (no double burst at the window edge)', () => {
  it('does not reset at a fixed boundary', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(900);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    // A fixed window starting at 0 would reset at 1000. A sliding window must not.
    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('frees capacity one request at a time as each request ages out', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(0);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(400);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    // Request at t=0 expires at t=1000; the one at t=400 is still counting.
    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    // Request at t=400 expires at t=1400.
    c.set(1400);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});

describe('SPEC: a request stops counting exactly windowMs after it was made', () => {
  it('still counts at t + windowMs - 1', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    c.set(500);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(1499);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('stops counting at exactly t + windowMs', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    c.set(500);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(1500);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});

describe('SPEC: rejected requests do not count against the limit', () => {
  it('a rejected request does not extend the block', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(0);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(500);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    c.set(900);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    // If the rejected calls at 500 and 900 had counted, the block would last past 1000.
    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});

describe('SPEC: tryAcquire returns allowed, remaining, retryAfterMs', () => {
  it('reports remaining decreasing to 0 on accepted requests', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('a rejected request has remaining 0', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('k');
    expect(rl.tryAcquire('k').remaining).toBe(0);
  });

  it('retryAfterMs is the time until the next request would be allowed', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(0);
    rl.tryAcquire('k');
    c.set(300);
    rl.tryAcquire('k');
    c.set(400);
    const d = rl.tryAcquire('k');
    expect(d.allowed).toBe(false);
    // Oldest accepted request (t=0) leaves the window at t=1000.
    expect(d.retryAfterMs).toBe(600);
    // Waiting exactly retryAfterMs must make the next request succeed.
    c.set(400 + d.retryAfterMs);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('retryAfterMs is accurate: one ms earlier is still rejected', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    c.set(0);
    rl.tryAcquire('k');
    c.set(200);
    const d = rl.tryAcquire('k');
    expect(d.retryAfterMs).toBe(800);
    c.set(200 + d.retryAfterMs - 1);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });
});

describe('SPEC: limits are per API key', () => {
  it('one key exhausting its limit does not affect another key', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });
});

describe('SPEC: invalid options throw RangeError', () => {
  const now = () => 0;

  it.each([0, -1, 1.5, NaN, Infinity])('rejects limit = %s', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000, now })).toThrow(RangeError);
  });

  it.each([0, -1, NaN, Infinity])('rejects windowMs = %s', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs, now })).toThrow(RangeError);
  });

  it('rejects missing options with RangeError, not TypeError', () => {
    expect(() => createRateLimiter(undefined as unknown as never)).toThrow(RangeError);
  });

  it('accepts a valid configuration without throwing', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 0.5, now })).not.toThrow();
  });
});
