import { describe, it, expect, vi } from 'vitest';
import { createRateLimiter } from '../src/index';

describe('rule 1: allow while fewer than limit requests are in the window', () => {
  it('allows requests until the limit is reached, then rejects', () => {
    let t = 0;
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: () => t });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });
});

describe('rule 2: window start is exclusive', () => {
  it('a request at t0 stops counting exactly at t0 + windowMs', () => {
    let t = 1000;
    const rl = createRateLimiter({ limit: 1, windowMs: 500, now: () => t });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    t = 1499;
    expect(rl.tryAcquire('k').allowed).toBe(false);
    t = 1500;
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});

describe('rule 3: rejected requests do not use a slot or extend the wait', () => {
  it('a rejected request does not push the retry time later', () => {
    let t = 0;
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: () => t });
    expect(rl.tryAcquire('k').allowed).toBe(true); // t=0
    t = 500;
    expect(rl.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 500 });
    t = 1000;
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});

describe('rule 5: keys are independent', () => {
  it('one key hitting its limit does not affect another key', () => {
    let t = 0;
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: () => t });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });
});

describe('rule 6: clock source and monotonic time', () => {
  it('uses Date.now() when no now() option is given', () => {
    const spy = vi.spyOn(Date, 'now').mockReturnValue(5000);
    try {
      const rl = createRateLimiter({ limit: 1, windowMs: 1000 });
      expect(rl.tryAcquire('k').allowed).toBe(true);
      expect(rl.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
    } finally {
      spy.mockRestore();
    }
  });

  it('never goes backwards: a clock that moves back is treated as the last seen time', () => {
    let t = 1000;
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: () => t });
    expect(rl.tryAcquire('k').allowed).toBe(true); // at 1000
    t = 500; // clock regresses
    expect(rl.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
  });
});

describe('rule 7: argument validation', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('throws RangeError for limit %s', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });

  it.each([0, -5, NaN, Infinity, -Infinity])('throws RangeError for windowMs %s', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });

  it('accepts a valid configuration', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 1 })).not.toThrow();
  });
});

describe('rule 4: retryAfterMs when rejected', () => {
  it('reports ms until the oldest counted request leaves the window', () => {
    let t = 0;
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: () => t });
    rl.tryAcquire('k'); // t=0
    t = 300;
    rl.tryAcquire('k'); // t=300
    t = 400;
    expect(rl.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 600 });
  });
});

describe('rule 4: return shape for allowed requests', () => {
  it('returns remaining free slots and retryAfterMs 0 when allowed', () => {
    let t = 0;
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: () => t });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });
});
