import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

describe('options validation', () => {
  it.each([
    [0, 1000], [-1, 1000], [1.5, 1000], [NaN, 1000], [Infinity, 1000],
    [5, 0], [5, -1], [5, NaN], [5, Infinity],
  ])('throws RangeError for limit=%s windowMs=%s', (limit, windowMs) => {
    expect(() => createRateLimiter({ limit, windowMs })).toThrow(RangeError);
  });
});

describe('rejection', () => {
  it('rejects over the limit with retryAfterMs until oldest expires', () => {
    let t = 100;
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: () => t });
    rl.tryAcquire('a'); // at 100
    t = 300;
    rl.tryAcquire('a'); // at 300
    t = 400;
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 700 });
  });

  it('tracks keys independently', () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: () => 0 });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('b').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
});

describe('sliding window', () => {
  it('a request stops counting exactly windowMs after it was made', () => {
    let t = 0;
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: () => t });
    rl.tryAcquire('a');
    t = 999;
    expect(rl.tryAcquire('a').allowed).toBe(false);
    t = 1000;
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('rejected requests do not count or extend the window', () => {
    let t = 0;
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: () => t });
    rl.tryAcquire('a');
    t = 500;
    expect(rl.tryAcquire('a').allowed).toBe(false);
    t = 1000;
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('prevents a double burst at the window edge', () => {
    let t = 0;
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: () => t });
    t = 900;
    for (let i = 0; i < 3; i++) rl.tryAcquire('a');
    t = 1100; // a fixed window would reset here
    expect(rl.tryAcquire('a').allowed).toBe(false);
    t = 1900;
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
  });

  it('remaining recovers as old requests expire', () => {
    let t = 0;
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: () => t });
    rl.tryAcquire('a');
    t = 600;
    rl.tryAcquire('a');
    t = 1000;
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });
});

describe('basic limiting', () => {
  it('allows up to limit and reports remaining', () => {
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: () => 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('a').remaining).toBe(1);
    expect(rl.tryAcquire('a').remaining).toBe(0);
  });
});
