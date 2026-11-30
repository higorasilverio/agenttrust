import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

function makeClock(start = 0) {
  let t = start;
  return {
    now: () => t,
    set: (v: number) => {
      t = v;
    },
    advance: (ms: number) => {
      t += ms;
    },
  };
}

describe('createRateLimiter', () => {
  it('allows up to limit requests and reports remaining', () => {
    const clock = makeClock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: clock.now });

    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('rejects over the limit with retryAfterMs until the oldest request expires', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });

    rl.tryAcquire('k'); // t=0
    clock.advance(300);
    rl.tryAcquire('k'); // t=300
    clock.advance(200); // t=500

    expect(rl.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 500 });
  });

  it('a request stops counting exactly windowMs after it was made', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

    expect(rl.tryAcquire('k').allowed).toBe(true); // t=0

    clock.set(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);

    clock.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('is a sliding window: no double burst at the window edge', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });

    clock.set(900);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);

    // A fixed window reset at t=1000 would allow two more here.
    // The sliding window frees nothing until the t=900 requests expire.
    clock.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(false);

    clock.set(1899);
    expect(rl.tryAcquire('k').allowed).toBe(false);

    clock.set(1900);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('rejected requests do not count against the limit', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

    expect(rl.tryAcquire('k').allowed).toBe(true); // t=0 accepted
    for (let i = 1; i <= 5; i++) {
      clock.set(i * 100);
      expect(rl.tryAcquire('k').allowed).toBe(false);
    }

    // Rejections at 100..500 must not extend the block. The accepted
    // request at t=0 is the only one counting, so it frees at t=1000.
    clock.set(1000);
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('keeps limits independent per key', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });

  it('recovers gradually as old requests expire', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: clock.now });

    rl.tryAcquire('k'); // t=0
    clock.set(400);
    rl.tryAcquire('k'); // t=400
    clock.set(700);
    rl.tryAcquire('k'); // t=700
    expect(rl.tryAcquire('k').allowed).toBe(false);

    clock.set(1000); // t=0 expires
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('uses Date.now when no clock is provided', () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 60_000 });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  describe('option validation', () => {
    it.each([0, -1, 1.5, NaN, Infinity])('throws RangeError for limit %s', (limit) => {
      expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
    });

    it.each([0, -1, NaN, Infinity])('throws RangeError for windowMs %s', (windowMs) => {
      expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
    });
  });
});
