import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

function clock(start = 0) {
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
    it.each([0, -1, 1.5, NaN, Infinity])('rejects limit %s', (limit) => {
      expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
    });

    it.each([0, -5, NaN, Infinity])('rejects windowMs %s', (windowMs) => {
      expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
    });

    it('accepts valid options', () => {
      expect(() => createRateLimiter({ limit: 1, windowMs: 1 })).not.toThrow();
    });
  });

  describe('basic limiting', () => {
    it('allows up to limit requests and then rejects', () => {
      const c = clock();
      const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });

      expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
      expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
      expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
      expect(rl.tryAcquire('a').allowed).toBe(false);
    });

    it('tracks keys independently', () => {
      const c = clock();
      const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

      expect(rl.tryAcquire('a').allowed).toBe(true);
      expect(rl.tryAcquire('a').allowed).toBe(false);
      expect(rl.tryAcquire('b').allowed).toBe(true);
    });

    it('uses Date.now by default', () => {
      const realNow = Date.now;
      let t = 5000;
      Date.now = () => t;
      try {
        const rl = createRateLimiter({ limit: 1, windowMs: 1000 });
        expect(rl.tryAcquire('a').allowed).toBe(true);
        expect(rl.tryAcquire('a').allowed).toBe(false);
        t += 1000;
        expect(rl.tryAcquire('a').allowed).toBe(true);
      } finally {
        Date.now = realNow;
      }
    });
  });

  describe('sliding window', () => {
    it('a request stops counting exactly windowMs after it was made', () => {
      const c = clock(0);
      const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

      expect(rl.tryAcquire('a').allowed).toBe(true); // at t=0
      c.set(999);
      expect(rl.tryAcquire('a').allowed).toBe(false); // still counts at 999
      c.set(1000);
      expect(rl.tryAcquire('a').allowed).toBe(true); // expired exactly at 1000
    });

    it('prevents a double burst at the window edge', () => {
      const c = clock(0);
      const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });

      // Burst of 3 at t=0
      for (let i = 0; i < 3; i++) expect(rl.tryAcquire('a').allowed).toBe(true);

      // Just before the edge, nothing has expired
      c.set(999);
      expect(rl.tryAcquire('a').allowed).toBe(false);

      // Only the three t=0 requests expire at t=1000, so a new burst of 3 is allowed
      // at exactly 1000, but not 4 total in any window.
      c.set(1000);
      expect(rl.tryAcquire('a').allowed).toBe(true);
      expect(rl.tryAcquire('a').allowed).toBe(true);
      expect(rl.tryAcquire('a').allowed).toBe(true);
      expect(rl.tryAcquire('a').allowed).toBe(false);
    });

    it('expires requests one at a time as the window slides', () => {
      const c = clock(0);
      const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });

      expect(rl.tryAcquire('a').allowed).toBe(true); // t=0
      c.set(500);
      expect(rl.tryAcquire('a').allowed).toBe(true); // t=500
      c.set(900);
      expect(rl.tryAcquire('a').allowed).toBe(false); // 0 still in window
      c.set(1000);
      // t=0 expired; only t=500 counts, so one slot is free
      expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
      expect(rl.tryAcquire('a').allowed).toBe(false);
    });
  });

  describe('rejected requests', () => {
    it('do not count against the limit', () => {
      const c = clock(0);
      const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

      expect(rl.tryAcquire('a').allowed).toBe(true); // t=0 accepted
      c.set(100);
      expect(rl.tryAcquire('a').allowed).toBe(false); // rejected, not recorded
      c.set(200);
      expect(rl.tryAcquire('a').allowed).toBe(false); // still rejected
      c.set(1000);
      // Only the t=0 request was recorded, so the slot frees at 1000
      expect(rl.tryAcquire('a').allowed).toBe(true);
    });
  });

  describe('retryAfterMs', () => {
    it('reports time until the oldest accepted request leaves the window', () => {
      const c = clock(0);
      const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });

      rl.tryAcquire('a'); // t=0
      c.set(300);
      rl.tryAcquire('a'); // t=300
      c.set(400);
      expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 600 });
    });

    it('retrying after retryAfterMs is allowed', () => {
      const c = clock(0);
      const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });

      rl.tryAcquire('a');
      c.set(300);
      rl.tryAcquire('a');
      c.set(400);
      const d = rl.tryAcquire('a');
      expect(d.allowed).toBe(false);

      c.advance(d.retryAfterMs);
      expect(rl.tryAcquire('a').allowed).toBe(true);
    });

    it('is 0 when allowed', () => {
      const c = clock();
      const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
      expect(rl.tryAcquire('a').retryAfterMs).toBe(0);
    });
  });
});
