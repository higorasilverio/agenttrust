import { describe, it, expect, vi } from 'vitest';
import { createRateLimiter } from '../src/index';

const clock = (start = 0) => {
  let t = start;
  return { now: () => t, set: (n: number) => (t = n) };
};

describe('validation (rule 7)', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects limit %s', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });
  it.each([0, -5, NaN, Infinity, -Infinity])('rejects windowMs %s', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });
  it('accepts valid options', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 1 })).not.toThrow(RangeError);
  });
});

describe('basic limiting (rules 1, 4)', () => {
  it('allows up to limit and reports remaining, then rejects', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
  });
});

describe('window edges (rule 2)', () => {
  it('a request no longer counts at t0 + windowMs', () => {
    const c = clock(100);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    c.set(1099);
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1 });
    c.set(1100);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
  it('slides rather than resetting in fixed windows', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('a'); // t=0
    c.set(900);
    rl.tryAcquire('a'); // t=900
    c.set(1000); // t=0 expired, t=900 still counts
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 900 });
  });
});

describe('rejections (rule 3)', () => {
  it('do not use a slot or extend the wait', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('a');
    c.set(500);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(500);
    c.set(900);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(100);
    c.set(1000);
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });
});

describe('keys (rule 5)', () => {
  it('are independent', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('b')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
});

describe('clock (rule 6)', () => {
  it('uses Date.now by default', () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(5000);
      const rl = createRateLimiter({ limit: 1, windowMs: 1000 });
      expect(rl.tryAcquire('a').allowed).toBe(true);
      vi.setSystemTime(5999);
      expect(rl.tryAcquire('a').allowed).toBe(false);
      vi.setSystemTime(6000);
      expect(rl.tryAcquire('a').allowed).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
  it('never goes backwards: a backwards clock reading is clamped', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('a'); // t=1000
    c.set(500); // clock jumps back; treated as 1000
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
  });
  it('clamps across keys too', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('a');
    c.set(0);
    rl.tryAcquire('b'); // recorded at 1000, not 0
    c.set(1500);
    expect(rl.tryAcquire('b')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 500 });
  });
});
