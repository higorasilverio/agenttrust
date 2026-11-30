import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

function setup(limit = 3, windowMs = 1000) {
  let t = 10_000;
  const rl = createRateLimiter({ limit, windowMs, now: () => t });
  return { rl, advance: (ms: number) => (t += ms) };
}

describe('allowing requests', () => {
  it('allows requests under the limit and reports remaining', () => {
    const { rl } = setup();
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('tracks keys independently', () => {
    const { rl } = setup(1);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('b').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
});

describe('rejecting requests', () => {
  it('rejects over the limit with retryAfterMs until oldest expires', () => {
    const { rl, advance } = setup(2, 1000);
    rl.tryAcquire('a'); // t=0
    advance(300);
    rl.tryAcquire('a'); // t=300
    advance(200); // t=500
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 500 });
  });
});

describe('option validation', () => {
  const bad: Array<[string, any]> = [
    ['limit 0', { limit: 0, windowMs: 1000 }],
    ['negative limit', { limit: -1, windowMs: 1000 }],
    ['fractional limit', { limit: 1.5, windowMs: 1000 }],
    ['NaN limit', { limit: NaN, windowMs: 1000 }],
    ['Infinity limit', { limit: Infinity, windowMs: 1000 }],
    ['windowMs 0', { limit: 1, windowMs: 0 }],
    ['negative windowMs', { limit: 1, windowMs: -5 }],
    ['NaN windowMs', { limit: 1, windowMs: NaN }],
    ['Infinity windowMs', { limit: 1, windowMs: Infinity }],
  ];
  it.each(bad)('throws RangeError for %s', (_name, opts) => {
    expect(() => createRateLimiter(opts)).toThrow(RangeError);
  });

  it('uses Date.now by default', () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 60_000 });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
});

describe('sliding window', () => {
  it('stops counting a request exactly windowMs after it was made', () => {
    const { rl, advance } = setup(1, 1000);
    rl.tryAcquire('a');
    advance(999);
    expect(rl.tryAcquire('a')).toMatchObject({ allowed: false, retryAfterMs: 1 });
    advance(1);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('does not allow a double burst at a window edge', () => {
    const { rl, advance } = setup(3, 1000);
    advance(900);
    for (let i = 0; i < 3; i++) rl.tryAcquire('a');
    advance(200); // 1100ms after start, only 200ms after the burst
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });

  it('frees slots one by one as requests age out', () => {
    const { rl, advance } = setup(2, 1000);
    rl.tryAcquire('a'); // 0
    advance(400);
    rl.tryAcquire('a'); // 400
    advance(600); // 1000: first expired
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('does not count rejected requests', () => {
    const { rl, advance } = setup(1, 1000);
    rl.tryAcquire('a'); // 0
    advance(500);
    rl.tryAcquire('a'); // rejected
    rl.tryAcquire('a'); // rejected
    advance(500); // 1000
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
});
