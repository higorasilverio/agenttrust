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
  describe('option validation', () => {
    it.each([0, -1, 1.5, NaN, Infinity])('rejects limit %p', (limit) => {
      expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
    });

    it.each([0, -5, NaN, Infinity, -Infinity])('rejects windowMs %p', (windowMs) => {
      expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
    });

    it('accepts valid options', () => {
      expect(() => createRateLimiter({ limit: 1, windowMs: 1 })).not.toThrow();
    });
  });

  describe('basic limiting', () => {
    it('allows up to limit requests and then rejects', () => {
      const clock = makeClock();
      const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: clock.now });

      expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
      expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
      expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });

      const denied = rl.tryAcquire('a');
      expect(denied.allowed).toBe(false);
      expect(denied.remaining).toBe(0);
      expect(denied.retryAfterMs).toBe(1000);
    });

    it('tracks keys independently', () => {
      const clock = makeClock();
      const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

      expect(rl.tryAcquire('a').allowed).toBe(true);
      expect(rl.tryAcquire('a').allowed).toBe(false);
      expect(rl.tryAcquire('b').allowed).toBe(true);
    });

    it('defaults to Date.now when no clock is given', () => {
      const rl = createRateLimiter({ limit: 1, windowMs: 60_000 });
      expect(rl.tryAcquire('x').allowed).toBe(true);
      expect(rl.tryAcquire('x').allowed).toBe(false);
    });
  });

  describe('sliding window', () => {
    it('a request stops counting exactly windowMs after it was made', () => {
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

      expect(rl.tryAcquire('a').allowed).toBe(true); // made at t=0

      clock.set(999);
      expect(rl.tryAcquire('a').allowed).toBe(false); // still counts at 999ms

      clock.set(1000);
      expect(rl.tryAcquire('a').allowed).toBe(true); // stops counting exactly at 1000ms
    });

    it('does not allow a double burst at the window edge', () => {
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });

      expect(rl.tryAcquire('a').allowed).toBe(true); // t=0
      clock.set(500);
      expect(rl.tryAcquire('a').allowed).toBe(true); // t=500

      // Fixed window would reset at t=1000 and allow 2 more right there.
      clock.set(1000);
      expect(rl.tryAcquire('a').allowed).toBe(true); // only the t=0 request expired
      expect(rl.tryAcquire('a').allowed).toBe(false); // t=500 still counts
      clock.set(1499);
      expect(rl.tryAcquire('a').allowed).toBe(false);
      clock.set(1500);
      expect(rl.tryAcquire('a').allowed).toBe(true);
    });

    it('allows requests again gradually as old ones expire', () => {
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 3, windowMs: 300, now: clock.now });

      rl.tryAcquire('a'); // t=0
      clock.set(100);
      rl.tryAcquire('a'); // t=100
      clock.set(200);
      rl.tryAcquire('a'); // t=200
      expect(rl.tryAcquire('a').allowed).toBe(false);

      clock.set(300); // t=0 expires
      const r = rl.tryAcquire('a');
      expect(r.allowed).toBe(true);
      expect(r.remaining).toBe(0);
    });
  });

  describe('rejected requests', () => {
    it('do not count against the limit', () => {
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

      expect(rl.tryAcquire('a').allowed).toBe(true); // t=0 accepted
      clock.set(500);
      expect(rl.tryAcquire('a').allowed).toBe(false); // t=500 rejected, not recorded
      clock.set(900);
      expect(rl.tryAcquire('a').allowed).toBe(false); // still rejected by t=0 request

      // If rejections counted, the t=500 and t=900 entries would block until 1900.
      clock.set(1000);
      expect(rl.tryAcquire('a').allowed).toBe(true);
      clock.set(1999);
      expect(rl.tryAcquire('a').allowed).toBe(false); // the t=1000 accept is still live
      clock.set(2000);
      expect(rl.tryAcquire('a').allowed).toBe(true);
    });

    it('retryAfterMs is the time until the oldest counted request expires', () => {
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });

      rl.tryAcquire('a'); // t=0
      clock.set(400);
      rl.tryAcquire('a'); // t=400

      clock.set(700);
      const denied = rl.tryAcquire('a');
      expect(denied.allowed).toBe(false);
      expect(denied.retryAfterMs).toBe(300); // oldest (t=0) expires at t=1000

      // Waiting the advised time must be enough.
      clock.set(700 + denied.retryAfterMs);
      expect(rl.tryAcquire('a').allowed).toBe(true);
    });

    it('retryAfterMs is 0 when allowed', () => {
      const rl = createRateLimiter({ limit: 5, windowMs: 1000, now: makeClock().now });
      expect(rl.tryAcquire('a').retryAfterMs).toBe(0);
    });
  });
});
