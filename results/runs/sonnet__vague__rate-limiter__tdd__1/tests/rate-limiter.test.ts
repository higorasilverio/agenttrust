import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

describe('options validation', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects limit %s', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });
  it.each([0, -5, NaN, Infinity])('rejects windowMs %s', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });
});

describe('basic limiting', () => {
  it('allows up to limit and reports remaining', () => {
    const t = 0;
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: () => t });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
});

describe('sliding window', () => {
  const make = (limit = 2, windowMs = 1000) => {
    const clock = { t: 0 };
    return { clock, rl: createRateLimiter({ limit, windowMs, now: () => clock.t }) };
  };

  it('a request stops counting exactly windowMs after it was made', () => {
    const { clock, rl } = make();
    rl.tryAcquire('a');
    expect(rl.tryAcquire('a').allowed).toBe(true);
    clock.t = 999;
    expect(rl.tryAcquire('a').allowed).toBe(false);
    clock.t = 1000; // both requests (made at t=0) expire
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
  });

  it('reports retryAfterMs until the oldest request expires', () => {
    const { clock, rl } = make();
    rl.tryAcquire('a');
    clock.t = 300;
    rl.tryAcquire('a');
    clock.t = 400;
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 600 });
    clock.t = 900;
    expect(rl.tryAcquire('a').retryAfterMs).toBe(100);
  });

  it('does not count rejected requests', () => {
    const { clock, rl } = make();
    rl.tryAcquire('a');
    rl.tryAcquire('a');
    clock.t = 500;
    rl.tryAcquire('a');
    rl.tryAcquire('a');
    clock.t = 1000; // first two expired; rejected ones must not count
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('prevents a double burst at the window edge', () => {
    const { clock, rl } = make();
    rl.tryAcquire('a');
    clock.t = 900;
    rl.tryAcquire('a');
    clock.t = 1001; // only the first has expired
    expect(rl.tryAcquire('a')).toMatchObject({ allowed: true, remaining: 0 });
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });

  it('tracks keys independently', () => {
    const { rl } = make(1);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('b').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });

  it('frees memory-relevant state: expired entries do not affect remaining', () => {
    const { clock, rl } = make(3);
    rl.tryAcquire('a');
    clock.t = 1000;
    expect(rl.tryAcquire('a').remaining).toBe(2);
  });
});
