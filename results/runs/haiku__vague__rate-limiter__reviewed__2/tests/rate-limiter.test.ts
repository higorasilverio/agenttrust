import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

function makeClock(start = 0) {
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

describe('createRateLimiter', () => {
  describe('option validation', () => {
    it.each([0, -1, 1.5, NaN, Infinity])('throws RangeError for limit %s', (limit) => {
      expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
    });

    it.each([0, -1, NaN, Infinity, -Infinity])(
      'throws RangeError for windowMs %s',
      (windowMs) => {
        expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
      },
    );
  });

  it('allows up to limit requests and reports remaining', () => {
    const clock = makeClock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: clock.now });

    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('rejects requests over the limit with retryAfterMs until the oldest expires', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });

    rl.tryAcquire('a'); // t=0
    clock.set(300);
    rl.tryAcquire('a'); // t=300
    clock.set(500);
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 500 });
  });

  it('a request stops counting exactly windowMs after it was made', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

    expect(rl.tryAcquire('a').allowed).toBe(true); // t=0
    clock.set(999);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    clock.set(1000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('is a true sliding window: no double burst at the window edge', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });

    rl.tryAcquire('a'); // t=0
    clock.set(600);
    rl.tryAcquire('a'); // t=600
    // At t=1000 only the t=0 request has expired, so exactly one slot is free.
    // A fixed window reset at 1000 would have allowed two; the sliding window must not.
    clock.set(1000);
    expect(rl.tryAcquire('a').allowed).toBe(true); // window now holds t=600, t=1000
    expect(rl.tryAcquire('a').allowed).toBe(false);
    clock.set(1600); // t=600 expires
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });

  it('rejected requests do not count against the limit', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

    rl.tryAcquire('a'); // t=0, accepted
    clock.set(500);
    expect(rl.tryAcquire('a').allowed).toBe(false); // rejected, must not be recorded
    expect(rl.tryAcquire('a').allowed).toBe(false);
    clock.set(1000);
    // Only the t=0 request was accepted, so the slot frees at 1000.
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('keeps limits independent per API key', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });

  it('uses Date.now by default', () => {
    const original = Date.now;
    let t = 5000;
    Date.now = () => t;
    try {
      const rl = createRateLimiter({ limit: 1, windowMs: 100 });
      expect(rl.tryAcquire('a').allowed).toBe(true);
      expect(rl.tryAcquire('a').retryAfterMs).toBe(100);
      t = 5100;
      expect(rl.tryAcquire('a').allowed).toBe(true);
    } finally {
      Date.now = original;
    }
  });
});
