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
  describe('basic limiting', () => {
    it('allows up to limit requests and reports remaining', () => {
      const clock = makeClock();
      const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: clock.now });

      expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
      expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
      expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    });

    it('rejects the request after the limit is reached', () => {
      const clock = makeClock();
      const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });

      rl.tryAcquire('k');
      rl.tryAcquire('k');
      const d = rl.tryAcquire('k');

      expect(d.allowed).toBe(false);
      expect(d.remaining).toBe(0);
    });

    it('limits each API key independently', () => {
      const clock = makeClock();
      const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

      expect(rl.tryAcquire('a').allowed).toBe(true);
      expect(rl.tryAcquire('a').allowed).toBe(false);
      expect(rl.tryAcquire('b').allowed).toBe(true);
    });
  });

  describe('sliding window', () => {
    it('frees a slot exactly windowMs after the request was made', () => {
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

      expect(rl.tryAcquire('k').allowed).toBe(true); // made at t=0

      clock.set(999);
      expect(rl.tryAcquire('k').allowed).toBe(false); // still counts at 999ms

      clock.set(1000);
      expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    });

    it('does not allow a double burst at the window edge', () => {
      // Fixed window of 1000ms with limit 2 would allow 4 requests across
      // the boundary at t=999 and t=1000. A sliding window must not.
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });

      clock.set(0);
      expect(rl.tryAcquire('k').allowed).toBe(true);
      clock.set(999);
      expect(rl.tryAcquire('k').allowed).toBe(true);

      clock.set(1000);
      // Only the request from t=0 has expired; the one from t=999 still counts.
      expect(rl.tryAcquire('k').allowed).toBe(true);
      expect(rl.tryAcquire('k').allowed).toBe(false);
    });

    it('expires requests one by one as they age out', () => {
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 3, windowMs: 100, now: clock.now });

      clock.set(0);
      rl.tryAcquire('k');
      clock.set(40);
      rl.tryAcquire('k');
      clock.set(80);
      rl.tryAcquire('k');

      clock.set(99);
      expect(rl.tryAcquire('k').allowed).toBe(false);

      clock.set(100); // t=0 expires
      expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });

      clock.set(139); // t=40 still live, t=80 and t=100 live too
      expect(rl.tryAcquire('k').allowed).toBe(false);

      clock.set(140); // t=40 expires
      expect(rl.tryAcquire('k').allowed).toBe(true);
    });
  });

  describe('rejected requests', () => {
    it('do not count against the limit', () => {
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

      rl.tryAcquire('k'); // accepted at t=0
      clock.set(500);
      for (let i = 0; i < 10; i++) {
        expect(rl.tryAcquire('k').allowed).toBe(false);
      }

      // If rejections had been recorded, the slot would stay blocked past t=1000.
      clock.set(1000);
      expect(rl.tryAcquire('k').allowed).toBe(true);
    });
  });

  describe('retryAfterMs', () => {
    it('is the wait until the oldest accepted request expires', () => {
      const clock = makeClock(0);
      const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });

      rl.tryAcquire('k'); // t=0
      clock.set(300);
      rl.tryAcquire('k'); // t=300

      clock.set(400);
      const d = rl.tryAcquire('k');
      expect(d.allowed).toBe(false);
      expect(d.retryAfterMs).toBe(600); // 0 + 1000 - 400

      // Waiting exactly retryAfterMs should make the next request succeed.
      clock.set(400 + d.retryAfterMs);
      expect(rl.tryAcquire('k').allowed).toBe(true);
    });

    it('is 0 for allowed requests', () => {
      const rl = createRateLimiter({ limit: 5, windowMs: 1000, now: makeClock().now });
      expect(rl.tryAcquire('k').retryAfterMs).toBe(0);
    });
  });

  describe('default clock', () => {
    it('uses Date.now when no clock is given', () => {
      const rl = createRateLimiter({ limit: 1, windowMs: 60_000 });
      expect(rl.tryAcquire('k').allowed).toBe(true);
      const d = rl.tryAcquire('k');
      expect(d.allowed).toBe(false);
      expect(d.retryAfterMs).toBeGreaterThan(0);
      expect(d.retryAfterMs).toBeLessThanOrEqual(60_000);
    });
  });

  describe('option validation', () => {
    const now = makeClock().now;

    it.each([0, -1, 1.5, NaN, Infinity])('rejects limit %s with RangeError', (limit) => {
      expect(() => createRateLimiter({ limit, windowMs: 1000, now })).toThrow(RangeError);
    });

    it.each([0, -1, NaN, Infinity])('rejects windowMs %s with RangeError', (windowMs) => {
      expect(() => createRateLimiter({ limit: 1, windowMs, now })).toThrow(RangeError);
    });
  });
});
