import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

function setup(limit = 3, windowMs = 1000) {
  let t = 0;
  const rl = createRateLimiter({ limit, windowMs, now: () => t });
  return { rl, set: (v: number) => (t = v) };
}

describe('allowing and remaining', () => {
  it('allows up to limit and reports remaining', () => {
    const { rl } = setup(3);
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('a').remaining).toBe(1);
    expect(rl.tryAcquire('a').remaining).toBe(0);
  });
});

describe('rejection', () => {
  it('rejects over the limit with retryAfterMs until oldest expires', () => {
    const { rl, set } = setup(2, 1000);
    set(100);
    rl.tryAcquire('a');
    set(300);
    rl.tryAcquire('a');
    set(400);
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 700 });
  });

  it('does not count rejected requests', () => {
    const { rl, set } = setup(1, 1000);
    set(0);
    rl.tryAcquire('a');
    set(500);
    rl.tryAcquire('a');
    set(1000);
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('tracks keys independently', () => {
    const { rl } = setup(1);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('b').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
});

describe('sliding window', () => {
  it('request stops counting exactly windowMs later', () => {
    const { rl, set } = setup(1, 1000);
    set(0);
    rl.tryAcquire('a');
    set(999);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    set(1000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('prevents a double burst at the window edge', () => {
    const { rl, set } = setup(3, 1000);
    set(900);
    for (let i = 0; i < 3; i++) rl.tryAcquire('a');
    set(1100);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    set(1900);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('frees slots gradually', () => {
    const { rl, set } = setup(2, 1000);
    set(0);
    rl.tryAcquire('a');
    set(500);
    rl.tryAcquire('a');
    set(1000);
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });
});

describe('validation', () => {
  it('throws RangeError for invalid options', () => {
    for (const bad of [
      { limit: 0, windowMs: 1000 },
      { limit: -1, windowMs: 1000 },
      { limit: 1.5, windowMs: 1000 },
      { limit: NaN, windowMs: 1000 },
      { limit: Infinity, windowMs: 1000 },
      { limit: 1, windowMs: 0 },
      { limit: 1, windowMs: -5 },
      { limit: 1, windowMs: NaN },
      { limit: 1, windowMs: Infinity },
    ]) {
      expect(() => createRateLimiter(bad)).toThrow(RangeError);
    }
  });
});
