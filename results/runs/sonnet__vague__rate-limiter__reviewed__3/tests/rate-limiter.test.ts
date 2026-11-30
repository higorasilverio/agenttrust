import { describe, expect, it } from 'vitest';
import { createRateLimiter } from '../src/index';

function setup(limit = 3, windowMs = 1000) {
  let t = 0;
  const rl = createRateLimiter({ limit, windowMs, now: () => t });
  return { rl, set: (v: number) => (t = v) };
}

describe('createRateLimiter', () => {
  it('allows up to limit and reports remaining', () => {
    const { rl } = setup();
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('a').remaining).toBe(1);
    expect(rl.tryAcquire('a').remaining).toBe(0);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });

  it('reports retryAfterMs until the oldest request expires', () => {
    const { rl, set } = setup();
    rl.tryAcquire('a');
    set(300);
    rl.tryAcquire('a');
    rl.tryAcquire('a');
    set(400);
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 600 });
  });

  it('request stops counting exactly windowMs later', () => {
    const { rl, set } = setup(1, 1000);
    rl.tryAcquire('a');
    set(999);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    set(1000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('rejected requests do not count', () => {
    const { rl, set } = setup(1, 1000);
    rl.tryAcquire('a');
    set(500);
    rl.tryAcquire('a');
    set(1000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('is a true sliding window (no edge double burst)', () => {
    const { rl, set } = setup(2, 1000);
    set(900);
    rl.tryAcquire('a');
    rl.tryAcquire('a');
    set(1100);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    set(1900);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('tracks keys independently', () => {
    const { rl } = setup(1);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('b').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });

  it('throws RangeError on invalid options', () => {
    const bad: Array<[number, number]> = [
      [0, 1], [-1, 1], [1.5, 1], [NaN, 1], [1, 0], [1, -5], [1, NaN], [1, Infinity],
    ];
    for (const [limit, windowMs] of bad) {
      expect(() => createRateLimiter({ limit, windowMs })).toThrow(RangeError);
    }
  });

  it('defaults to Date.now', () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 60000 });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
});
