import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

function fakeClock(start = 0) {
  let t = start;
  return {
    now: () => t,
    set: (value: number) => {
      t = value;
    },
    advance: (ms: number) => {
      t += ms;
    },
  };
}

describe('option validation', () => {
  it('throws RangeError when limit is not a positive integer', () => {
    expect(() => createRateLimiter({ limit: 0, windowMs: 1000 })).toThrow(RangeError);
    expect(() => createRateLimiter({ limit: -1, windowMs: 1000 })).toThrow(RangeError);
    expect(() => createRateLimiter({ limit: 1.5, windowMs: 1000 })).toThrow(RangeError);
    expect(() => createRateLimiter({ limit: NaN, windowMs: 1000 })).toThrow(RangeError);
  });

  it('throws RangeError when windowMs is not a positive finite number', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 0 })).toThrow(RangeError);
    expect(() => createRateLimiter({ limit: 1, windowMs: -5 })).toThrow(RangeError);
    expect(() => createRateLimiter({ limit: 1, windowMs: Infinity })).toThrow(RangeError);
    expect(() => createRateLimiter({ limit: 1, windowMs: NaN })).toThrow(RangeError);
  });

  it('accepts valid options without throwing', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 1 })).not.toThrow();
  });
});

describe('limit per key', () => {
  it('allows up to limit requests within the window', () => {
    const clock = fakeClock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: clock.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });

  it('reports remaining requests', () => {
    const clock = fakeClock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });
    expect(rl.tryAcquire('a')).toMatchObject({ allowed: true, remaining: 1 });
    expect(rl.tryAcquire('a')).toMatchObject({ allowed: true, remaining: 0 });
    expect(rl.tryAcquire('a')).toMatchObject({ allowed: false, remaining: 0 });
  });

  it('tracks each API key independently', () => {
    const clock = fakeClock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });
});

describe('retryAfterMs', () => {
  it('is 0 for allowed requests', () => {
    const clock = fakeClock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });
    expect(rl.tryAcquire('a').retryAfterMs).toBe(0);
  });

  it('is the time until the oldest counted request leaves the window', () => {
    const clock = fakeClock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });
    rl.tryAcquire('a'); // t=0
    clock.set(300);
    rl.tryAcquire('a'); // t=300
    clock.set(400);
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 600 });
  });
});

describe('sliding window', () => {
  it('stops counting a request exactly windowMs after it was made', () => {
    const clock = fakeClock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });
    expect(rl.tryAcquire('a').allowed).toBe(true); // t=0
    clock.set(999);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    clock.set(1000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('does not allow a double burst at a window edge', () => {
    // Fixed window would allow 2 requests at t=999 and t=1000 (limit 2 each window).
    // Sliding window must reject the second burst until earlier requests expire.
    const clock = fakeClock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });
    expect(rl.tryAcquire('a').allowed).toBe(true); // t=0
    clock.set(999);
    expect(rl.tryAcquire('a').allowed).toBe(true); // t=999
    clock.set(1000);
    expect(rl.tryAcquire('a').allowed).toBe(true); // t=1000: only the t=0 request expired
    expect(rl.tryAcquire('a').allowed).toBe(false); // t=1000: t=999 and t=1000 are counted
  });

  it('rejected requests do not count against the limit', () => {
    const clock = fakeClock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });
    expect(rl.tryAcquire('a').allowed).toBe(true); // t=0 counted
    clock.set(500);
    expect(rl.tryAcquire('a').allowed).toBe(false); // rejected at t=500, must not count
    clock.set(1000);
    // Only the t=0 request counted, and it has now expired.
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
});

describe('default clock', () => {
  it('uses Date.now when now is not provided', () => {
    const originalNow = Date.now;
    let t = 10_000;
    Date.now = () => t;
    try {
      const rl = createRateLimiter({ limit: 1, windowMs: 1000 });
      expect(rl.tryAcquire('a').allowed).toBe(true);
      expect(rl.tryAcquire('a').allowed).toBe(false);
      t = 11_000;
      expect(rl.tryAcquire('a').allowed).toBe(true);
    } finally {
      Date.now = originalNow;
    }
  });
});
