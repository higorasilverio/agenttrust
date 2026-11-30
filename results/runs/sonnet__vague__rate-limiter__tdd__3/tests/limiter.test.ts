import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

describe('options validation', () => {
  it.each([
    [{ limit: 0, windowMs: 1000 }],
    [{ limit: -1, windowMs: 1000 }],
    [{ limit: 1.5, windowMs: 1000 }],
    [{ limit: NaN, windowMs: 1000 }],
    [{ limit: 1, windowMs: 0 }],
    [{ limit: 1, windowMs: -5 }],
    [{ limit: 1, windowMs: Infinity }],
    [{ limit: 1, windowMs: NaN }],
  ])('throws RangeError for %j', (opts) => {
    expect(() => createRateLimiter(opts)).toThrow(RangeError);
  });
});

describe('basic limiting', () => {
  it('allows up to limit and reports remaining', () => {
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: () => 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('a').remaining).toBe(1);
    expect(rl.tryAcquire('a').remaining).toBe(0);
  });
});

describe('sliding window', () => {
  const setup = (limit = 2, windowMs = 1000) => {
    let t = 0;
    const rl = createRateLimiter({ limit, windowMs, now: () => t });
    return { rl, set: (v: number) => { t = v; } };
  };

  it('rejects over the limit with retryAfterMs until oldest expires', () => {
    const { rl, set } = setup();
    set(100); rl.tryAcquire('a');
    set(300); rl.tryAcquire('a');
    set(400);
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 700 });
  });

  it('a request stops counting exactly windowMs after it was made', () => {
    const { rl, set } = setup();
    set(100); rl.tryAcquire('a');
    set(300); rl.tryAcquire('a');
    set(1099);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    set(1100);
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('rejected requests do not count', () => {
    const { rl, set } = setup();
    set(0); rl.tryAcquire('a'); rl.tryAcquire('a');
    set(500); rl.tryAcquire('a'); rl.tryAcquire('a');
    set(1000);
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });

  it('prevents a double burst at the window edge', () => {
    const { rl, set } = setup();
    set(900); rl.tryAcquire('a'); rl.tryAcquire('a');
    set(1100);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });

  it('tracks keys independently', () => {
    const { rl } = setup(1);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });

  it('uses Date.now by default', () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 60000 });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    const d = rl.tryAcquire('a');
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBeGreaterThan(0);
    expect(d.retryAfterMs).toBeLessThanOrEqual(60000);
  });
});
