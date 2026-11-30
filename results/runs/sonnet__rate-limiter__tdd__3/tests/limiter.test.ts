import { describe, it, expect, vi } from 'vitest';
import { createRateLimiter } from '../src/index';

function setup(limit: number, windowMs: number, start = 0) {
  let t = start;
  const rl = createRateLimiter({ limit, windowMs, now: () => t });
  return { rl, set: (v: number) => (t = v) };
}

describe('allow / reject (rules 1, 4)', () => {
  it('allows up to limit with decreasing remaining, then rejects', () => {
    const { rl } = setup(3, 1000);
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
  });
});

describe('sliding window (rules 1-3)', () => {
  it('window start is exclusive: slot frees at t0 + windowMs', () => {
    const { rl, set } = setup(1, 1000, 100);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    set(1099);
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1 });
    set(1100);
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('is truly sliding: no double burst at the edge', () => {
    const { rl, set } = setup(2, 1000, 0);
    set(500);
    rl.tryAcquire('a');
    set(900);
    rl.tryAcquire('a');
    set(1000); // fixed window would reset here
    expect(rl.tryAcquire('a').allowed).toBe(false);
    set(1500); // first hit leaves
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('remaining reflects slots freed by expiry', () => {
    const { rl, set } = setup(3, 1000, 0);
    rl.tryAcquire('a');
    set(400);
    rl.tryAcquire('a');
    set(1000);
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
  });

  it('rejected requests do not use a slot or extend the wait', () => {
    const { rl, set } = setup(1, 1000, 0);
    rl.tryAcquire('a');
    set(500);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(500);
    set(900);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(100);
    set(1000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
});

describe('keys (rule 5)', () => {
  it('keys are independent', () => {
    const { rl } = setup(1, 1000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('b')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(false);
  });
});

describe('clock (rule 6)', () => {
  it('uses Date.now by default', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(5000);
      const rl = createRateLimiter({ limit: 1, windowMs: 1000 });
      expect(rl.tryAcquire('a').allowed).toBe(true);
      vi.setSystemTime(5400);
      expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 600 });
      vi.setSystemTime(6000);
      expect(rl.tryAcquire('a').allowed).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('time never goes backwards: a regressing clock is clamped', () => {
    const { rl, set } = setup(1, 1000, 1000);
    rl.tryAcquire('a');
    set(0); // clock jumps back; must be treated as 1000
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
  });

  it('a regressing clock does not corrupt later expiry', () => {
    const { rl, set } = setup(2, 1000, 1000);
    rl.tryAcquire('a'); // at 1000
    set(500); // clamped to 1000
    rl.tryAcquire('a'); // recorded at 1000, not 500
    set(1999);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    set(2000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
});

describe('validation (rule 7)', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects limit %s', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });
  it.each([0, -5, NaN, Infinity, -Infinity])('rejects windowMs %s', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });
  it('accepts valid options', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 1 })).not.toThrow();
  });
});
