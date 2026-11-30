import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

function setup(limit = 2, windowMs = 1000) {
  let t = 0;
  const rl = createRateLimiter({ limit, windowMs, now: () => t });
  return { rl, set: (n: number) => (t = n) };
}

describe('rate limiter', () => {
  it('allows up to limit and reports remaining', () => {
    const { rl } = setup(2);
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
  });

  it('window start is exclusive', () => {
    const { rl, set } = setup(1);
    rl.tryAcquire('a');
    set(999);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    set(1000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('rejected requests do not count or extend the wait', () => {
    const { rl, set } = setup(1);
    rl.tryAcquire('a');
    set(500);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(500);
    set(900);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(100);
    set(1000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('is a true sliding window (no edge burst)', () => {
    const { rl, set } = setup(2);
    set(900);
    rl.tryAcquire('a');
    rl.tryAcquire('a');
    set(1100);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    set(1900);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('retryAfterMs is based on the oldest counted request', () => {
    const { rl, set } = setup(2);
    rl.tryAcquire('a');
    set(300);
    rl.tryAcquire('a');
    set(400);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(600);
  });

  it('keys are independent', () => {
    const { rl } = setup(1);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('b').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });

  it('never goes backwards in time', () => {
    const { rl, set } = setup(1);
    set(1000);
    rl.tryAcquire('a');
    set(0);
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
  });

  it('uses Date.now by default', () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 60000 });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });

  it('validates options', () => {
    for (const limit of [0, -1, 1.5, NaN, Infinity]) {
      expect(() => createRateLimiter({ limit, windowMs: 10 })).toThrow(RangeError);
    }
    for (const windowMs of [0, -5, NaN, Infinity]) {
      expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
    }
  });
});
