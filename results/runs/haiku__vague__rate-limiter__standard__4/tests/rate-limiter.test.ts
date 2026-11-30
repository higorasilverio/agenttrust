import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

function makeClock(start = 0) {
  let t = start;
  return {
    now: () => t,
    set(value: number) {
      t = value;
    },
    advance(ms: number) {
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

    it('accepts a valid configuration', () => {
      expect(() => createRateLimiter({ limit: 1, windowMs: 1 })).not.toThrow();
    });
  });

  describe('basic limiting', () => {
    it('allows up to limit requests and then rejects', () => {
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: clock.now });

      expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
      expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
      expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });

      const denied = rl.tryAcquire('a');
      expect(denied.allowed).toBe(false);
      expect(denied.remaining).toBe(0);
    });

    it('tracks keys independently', () => {
      const clock = makeClock(0);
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
    it('stops counting a request exactly windowMs after it was made', () => {
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

      expect(rl.tryAcquire('a').allowed).toBe(true); // made at t=0

      clock.set(999);
      expect(rl.tryAcquire('a').allowed).toBe(false); // still counts at 999ms

      clock.set(1000);
      expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    });

    it('frees slots one at a time as individual requests age out', () => {
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 2, windowMs: 100, now: clock.now });

      expect(rl.tryAcquire('a').allowed).toBe(true); // t=0
      clock.set(50);
      expect(rl.tryAcquire('a').allowed).toBe(true); // t=50
      clock.set(60);
      expect(rl.tryAcquire('a').allowed).toBe(false);

      clock.set(100); // t=0 request expires, t=50 still counts
      expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
      expect(rl.tryAcquire('a').allowed).toBe(false);

      clock.set(150); // t=50 request expires
      expect(rl.tryAcquire('a').allowed).toBe(true);
    });

    it('prevents a double burst at the window edge', () => {
      // Fixed window of 1000ms with limit 5 would allow 10 requests across
      // the boundary at t=999 and t=1000. A sliding window must not.
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 5, windowMs: 1000, now: clock.now });

      clock.set(900);
      let allowedBefore = 0;
      for (let i = 0; i < 5; i++) if (rl.tryAcquire('a').allowed) allowedBefore++;
      expect(allowedBefore).toBe(5);

      clock.set(1000);
      let allowedAfter = 0;
      for (let i = 0; i < 5; i++) if (rl.tryAcquire('a').allowed) allowedAfter++;
      expect(allowedAfter).toBe(0);
    });

    it('does not count rejected requests against the limit', () => {
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

      expect(rl.tryAcquire('a').allowed).toBe(true); // t=0
      clock.set(500);
      // Many rejections at t=500 must not extend the block.
      for (let i = 0; i < 10; i++) expect(rl.tryAcquire('a').allowed).toBe(false);

      clock.set(1000); // only the t=0 request should matter
      expect(rl.tryAcquire('a').allowed).toBe(true);
    });
  });

  describe('retryAfterMs', () => {
    it('reports time until the oldest counted request expires', () => {
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });

      rl.tryAcquire('a'); // t=0
      clock.set(300);
      rl.tryAcquire('a'); // t=300

      clock.set(400);
      const denied = rl.tryAcquire('a');
      expect(denied.allowed).toBe(false);
      expect(denied.retryAfterMs).toBe(600); // 0 + 1000 - 400

      // Waiting exactly retryAfterMs should allow the request.
      clock.set(400 + 600);
      expect(rl.tryAcquire('a').allowed).toBe(true);
    });

    it('returns 0 retryAfterMs for allowed requests', () => {
      const rl = createRateLimiter({ limit: 5, windowMs: 1000, now: makeClock(0).now });
      expect(rl.tryAcquire('a').retryAfterMs).toBe(0);
    });
  });
});
