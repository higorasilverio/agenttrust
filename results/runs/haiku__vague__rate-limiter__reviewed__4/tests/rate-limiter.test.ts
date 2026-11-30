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

describe('createRateLimiter', () => {
  describe('option validation', () => {
    it.each([0, -1, 1.5, NaN, Infinity])('rejects limit %p', (limit) => {
      expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
    });

    it.each([0, -5, NaN, Infinity])('rejects windowMs %p', (windowMs) => {
      expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
    });

    it('accepts valid options', () => {
      expect(() => createRateLimiter({ limit: 1, windowMs: 1 })).not.toThrow();
    });
  });

  describe('basic limiting', () => {
    it('allows up to limit requests and then rejects', () => {
      const clock = fakeClock(1000);
      const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: clock.now });

      expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
      expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
      expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
      expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
    });

    it('tracks keys independently', () => {
      const clock = fakeClock();
      const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

      expect(rl.tryAcquire('a').allowed).toBe(true);
      expect(rl.tryAcquire('a').allowed).toBe(false);
      expect(rl.tryAcquire('b').allowed).toBe(true);
    });

    it('uses Date.now by default', () => {
      const rl = createRateLimiter({ limit: 1, windowMs: 60_000 });
      expect(rl.tryAcquire('k').allowed).toBe(true);
      expect(rl.tryAcquire('k').allowed).toBe(false);
    });
  });

  describe('sliding window', () => {
    it('a request stops counting exactly windowMs after it was made', () => {
      const clock = fakeClock(0);
      const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

      expect(rl.tryAcquire('a').allowed).toBe(true);

      clock.set(999);
      expect(rl.tryAcquire('a').allowed).toBe(false);

      clock.set(1000);
      expect(rl.tryAcquire('a').allowed).toBe(true);
    });

    it('does not allow a double burst at the window edge', () => {
      // Fixed window of 1000ms with limit 2 would allow 4 requests across
      // the boundary at t=999 and t=1000. A sliding window must not.
      const clock = fakeClock(0);
      const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });

      expect(rl.tryAcquire('a').allowed).toBe(true); // t=0
      clock.set(500);
      expect(rl.tryAcquire('a').allowed).toBe(true); // t=500

      clock.set(999);
      expect(rl.tryAcquire('a').allowed).toBe(false);

      clock.set(1000); // t=0 request expires
      expect(rl.tryAcquire('a').allowed).toBe(true);
      expect(rl.tryAcquire('a').allowed).toBe(false); // t=500 still counts
    });

    it('slides gradually as individual requests expire', () => {
      const clock = fakeClock(0);
      const rl = createRateLimiter({ limit: 2, windowMs: 100, now: clock.now });

      expect(rl.tryAcquire('a').allowed).toBe(true); // t=0
      clock.set(50);
      expect(rl.tryAcquire('a').allowed).toBe(true); // t=50
      clock.set(60);
      expect(rl.tryAcquire('a').allowed).toBe(false);
      clock.set(100);
      expect(rl.tryAcquire('a').allowed).toBe(true); // t=100, t=0 expired
      clock.set(149);
      expect(rl.tryAcquire('a').allowed).toBe(false); // t=50 and t=100 count
      clock.set(150);
      expect(rl.tryAcquire('a').allowed).toBe(true); // t=50 expired
    });
  });

  describe('rejected requests', () => {
    it('do not count against the limit', () => {
      const clock = fakeClock(0);
      const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

      expect(rl.tryAcquire('a').allowed).toBe(true); // t=0
      clock.set(500);
      expect(rl.tryAcquire('a').allowed).toBe(false);
      expect(rl.tryAcquire('a').allowed).toBe(false);

      // Only the t=0 request counts, so it is free again at t=1000,
      // not at t=1500 (which would be the case if rejections counted).
      clock.set(1000);
      expect(rl.tryAcquire('a').allowed).toBe(true);
    });
  });

  describe('retryAfterMs', () => {
    it('reports time until the oldest accepted request expires', () => {
      const clock = fakeClock(100);
      const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });

      rl.tryAcquire('a'); // t=100
      clock.set(300);
      rl.tryAcquire('a'); // t=300

      clock.set(400);
      expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 700 });

      clock.set(700);
      const d = rl.tryAcquire('a');
      expect(d).toEqual({ allowed: false, remaining: 0, retryAfterMs: 400 });

      // Waiting exactly retryAfterMs makes the next request succeed.
      clock.set(700 + 400);
      expect(rl.tryAcquire('a').allowed).toBe(true);
    });
  });
});
