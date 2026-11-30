import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

function setup(limit = 2, windowMs = 100) {
  let t = 1000;
  const rl = createRateLimiter({ limit, windowMs, now: () => t });
  return { rl, set: (n: number) => (t = n) };
}

describe('rate limiter', () => {
  it('allows up to limit and reports remaining', () => {
    const { rl } = setup(2);
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 100 });
  });
  it('window start is exclusive', () => {
    const { rl, set } = setup(1);
    rl.tryAcquire('a');
    set(1099);
    expect(rl.tryAcquire('a')).toMatchObject({ allowed: false, retryAfterMs: 1 });
    set(1100);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
  it('rejections do not count or extend the wait', () => {
    const { rl, set } = setup(1);
    rl.tryAcquire('a');
    set(1050);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(50);
    set(1099);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(1);
    set(1100);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
  it('is a true sliding window (no edge double burst)', () => {
    const { rl, set } = setup(2);
    rl.tryAcquire('a');
    set(1090);
    rl.tryAcquire('a');
    set(1110);
    expect(rl.tryAcquire('a')).toMatchObject({ allowed: true, remaining: 0 });
    expect(rl.tryAcquire('a')).toMatchObject({ allowed: false, retryAfterMs: 80 });
  });
  it('keys are independent', () => {
    const { rl } = setup(1);
    rl.tryAcquire('a');
    expect(rl.tryAcquire('b').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
  it('time never goes backwards', () => {
    const { rl, set } = setup(1);
    rl.tryAcquire('a');
    set(500);
    expect(rl.tryAcquire('a')).toMatchObject({ allowed: false, retryAfterMs: 100 });
  });
  it('uses Date.now by default', () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 60000 });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
  it('validates options', () => {
    for (const limit of [0, -1, 1.5, NaN, Infinity])
      expect(() => createRateLimiter({ limit, windowMs: 10 })).toThrow(RangeError);
    for (const windowMs of [0, -5, NaN, Infinity])
      expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });
});
