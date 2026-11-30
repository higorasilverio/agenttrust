import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

function clock(start = 1000) {
  let t = start;
  return { now: () => t, set: (v: number) => (t = v), adv: (d: number) => (t += d) };
}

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

describe('limiting (rules 1, 4)', () => {
  it('allows up to limit and reports remaining', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });
  it('rejects beyond limit with remaining 0 and retryAfterMs', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('a');
    c.adv(100);
    rl.tryAcquire('a');
    c.adv(200); // t=300
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 700 });
  });
});

describe('window edges (rule 2)', () => {
  it('request no longer counts at t0 + windowMs', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    c.set(999);
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1 });
    c.set(1000);
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });
  it('slides rather than resetting in fixed windows', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(900);
    rl.tryAcquire('a');
    rl.tryAcquire('a');
    c.set(1100); // a fixed window would reset here
    expect(rl.tryAcquire('a').allowed).toBe(false);
    c.set(1900);
    expect(rl.tryAcquire('a').allowed).toBe(true);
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
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
});

describe('keys (rule 5)', () => {
  it('are independent', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });
});

describe('clock (rule 6)', () => {
  it('uses Date.now by default', () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 60000 });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
  it('never goes backwards: a regressing clock is clamped', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('a');
    c.set(500);
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
    c.set(2000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
});
