import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

describe('validation (rule 7)', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('throws RangeError for limit %s', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });
  it.each([0, -5, NaN, Infinity, -Infinity])('throws RangeError for windowMs %s', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });
  it('accepts valid options', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 1 })).not.toThrow();
  });
});

function setup(limit: number, windowMs: number, start = 1000) {
  let t = start;
  const rl = createRateLimiter({ limit, windowMs, now: () => t });
  return { rl, set: (v: number) => (t = v), advance: (d: number) => (t += d) };
}

describe('window edges, rejects, keys, clock (rules 2, 3, 5, 6)', () => {
  it('window start is exclusive: request leaves at t0 + windowMs', () => {
    const { rl, advance } = setup(1, 1000);
    rl.tryAcquire('a');
    advance(999);
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1 });
    advance(1);
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });
  it('rejected requests do not use a slot or extend the wait', () => {
    const { rl, advance } = setup(1, 1000);
    rl.tryAcquire('a'); // t=1000
    advance(400);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(600);
    advance(400);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(200);
    advance(200); // t=2000
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
  it('sliding window: no double burst at the edge', () => {
    const { rl, set } = setup(2, 1000, 0);
    set(900);
    rl.tryAcquire('a');
    rl.tryAcquire('a');
    set(1100);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    set(1900);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
  it('keys are independent', () => {
    const { rl } = setup(1, 1000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('b').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
  it('time never goes backwards', () => {
    const { rl, set } = setup(1, 1000, 5000);
    rl.tryAcquire('a'); // t=5000
    set(1000); // clock jumps back; treated as 5000
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
  });
  it('clamps backwards time across keys', () => {
    const { rl, set } = setup(1, 1000, 5000);
    rl.tryAcquire('a');
    set(100);
    rl.tryAcquire('b'); // recorded at 5000, not 100
    set(5500);
    expect(rl.tryAcquire('b').retryAfterMs).toBe(500);
  });
  it('uses Date.now by default', () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 60_000 });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    const d = rl.tryAcquire('a');
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBeGreaterThan(0);
    expect(d.retryAfterMs).toBeLessThanOrEqual(60_000);
  });
});

describe('allowing and rejecting (rules 1, 4)', () => {
  it('allows up to limit and reports remaining', () => {
    const { rl } = setup(3, 1000);
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });
  it('rejects over limit with remaining 0 and retryAfterMs until oldest leaves', () => {
    const { rl, advance } = setup(2, 1000);
    rl.tryAcquire('a'); // t=1000
    advance(300);
    rl.tryAcquire('a'); // t=1300
    advance(200); // t=1500
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 500 });
  });
});
