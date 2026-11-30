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

    it.each([0, -1, NaN, Infinity])('throws RangeError for windowMs %s', (windowMs) => {
      expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
    });
  });

  describe('basic limiting', () => {
    it('allows up to limit requests and reports remaining', () => {
      const clock = makeClock();
      const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: clock.now });

      expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
      expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
      expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    });

    it('rejects the request over the limit with remaining 0', () => {
      const clock = makeClock();
      const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });
      rl.tryAcquire('a');
      rl.tryAcquire('a');
      const d = rl.tryAcquire('a');
      expect(d.allowed).toBe(false);
      expect(d.remaining).toBe(0);
    });

    it('tracks keys independently', () => {
      const clock = makeClock();
      const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });
      expect(rl.tryAcquire('a').allowed).toBe(true);
      expect(rl.tryAcquire('a').allowed).toBe(false);
      expect(rl.tryAcquire('b').allowed).toBe(true);
    });
  });

  describe('sliding window', () => {
    it('reports retryAfterMs as time until the oldest request expires', () => {
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });
      rl.tryAcquire('a'); // t=0
      clock.set(300);
      rl.tryAcquire('a'); // t=300
      clock.set(500);
      const d = rl.tryAcquire('a');
      expect(d).toEqual({ allowed: false, remaining: 0, retryAfterMs: 500 });
    });

    it('a request stops counting exactly windowMs after it was made', () => {
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });
      expect(rl.tryAcquire('a').allowed).toBe(true); // t=0

      clock.set(999);
      expect(rl.tryAcquire('a').allowed).toBe(false);

      clock.set(1000);
      expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    });

    it('does not allow a double burst at the window edge', () => {
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });
      rl.tryAcquire('a'); // t=0
      rl.tryAcquire('a'); // t=0
      clock.set(999);
      // A fixed window would reset at 1000; the sliding window must not.
      expect(rl.tryAcquire('a').allowed).toBe(false);
      clock.set(1000);
      expect(rl.tryAcquire('a').allowed).toBe(true);
      expect(rl.tryAcquire('a').allowed).toBe(true);
      expect(rl.tryAcquire('a').allowed).toBe(false);
    });

    it('frees capacity gradually as individual requests expire', () => {
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });
      rl.tryAcquire('a'); // t=0
      clock.set(400);
      rl.tryAcquire('a'); // t=400
      clock.set(1000); // first expired, second still live
      expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
      expect(rl.tryAcquire('a').allowed).toBe(false);
      clock.set(1400); // second expires
      expect(rl.tryAcquire('a').allowed).toBe(true);
    });
  });

  describe('rejected requests', () => {
    it('do not count against the limit', () => {
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });
      rl.tryAcquire('a'); // t=0, accepted
      for (let i = 0; i < 10; i++) {
        expect(rl.tryAcquire('a').allowed).toBe(false); // rejected, not recorded
      }
      clock.set(1000);
      // Only the accepted request at t=0 would have counted; it has expired.
      expect(rl.tryAcquire('a').allowed).toBe(true);
    });

    it('retryAfterMs stays anchored to the oldest accepted request', () => {
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });
      rl.tryAcquire('a'); // t=0
      clock.set(600);
      expect(rl.tryAcquire('a').retryAfterMs).toBe(400);
      clock.set(900);
      expect(rl.tryAcquire('a').retryAfterMs).toBe(100);
    });
  });
});
