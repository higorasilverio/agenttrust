import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

function setup(limit = 3, windowMs = 1000) {
  let t = 10_000;
  const rl = createRateLimiter({ limit, windowMs, now: () => t });
  return { rl, adv: (d: number) => (t += d) };
}

describe('createRateLimiter', () => {
  it('allows up to limit and reports remaining', () => {
    const { rl } = setup();
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('a').remaining).toBe(1);
    expect(rl.tryAcquire('a').remaining).toBe(0);
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
  });

  it('tracks keys independently', () => {
    const { rl } = setup(1);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });

  it('request stops counting exactly windowMs later', () => {
    const { rl, adv } = setup(1);
    rl.tryAcquire('a');
    adv(999);
    const d = rl.tryAcquire('a');
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBe(1);
    adv(1);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('is a true sliding window (no edge double burst)', () => {
    const { rl, adv } = setup(2, 1000);
    rl.tryAcquire('a');
    adv(900);
    rl.tryAcquire('a');
    adv(150);
    expect(rl.tryAcquire('a')).toMatchObject({ allowed: true, remaining: 0 });
    expect(rl.tryAcquire('a')).toMatchObject({ allowed: false, retryAfterMs: 850 });
  });

  it('rejected requests do not count', () => {
    const { rl, adv } = setup(1);
    rl.tryAcquire('a');
    adv(500);
    rl.tryAcquire('a');
    adv(500);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('retryAfterMs points at the oldest request expiry', () => {
    const { rl, adv } = setup(2, 1000);
    rl.tryAcquire('a');
    adv(300);
    rl.tryAcquire('a');
    adv(100);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(600);
  });

  it('uses Date.now by default', () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 60_000 });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });

  it('throws RangeError on invalid options', () => {
    const bad = [
      { limit: 0, windowMs: 1 },
      { limit: -1, windowMs: 1 },
      { limit: 1.5, windowMs: 1 },
      { limit: NaN, windowMs: 1 },
      { limit: Infinity, windowMs: 1 },
      { limit: 1, windowMs: 0 },
      { limit: 1, windowMs: -5 },
      { limit: 1, windowMs: NaN },
      { limit: 1, windowMs: Infinity },
    ];
    for (const o of bad) {
      expect(() => createRateLimiter(o)).toThrow(RangeError);
    }
  });
});
