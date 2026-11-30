import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

function makeClock(start = 0) {
  let t = start;
  return {
    now: () => t,
    advance: (ms: number) => {
      t += ms;
    },
  };
}

describe('createRateLimiter validation', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects limit %s', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });

  it.each([0, -5, NaN, Infinity, -Infinity])('rejects windowMs %s', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });

  it('accepts valid options', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 1 })).not.toThrow();
  });
});

describe('tryAcquire', () => {
  it('allows up to limit requests and reports remaining', () => {
    const clock = makeClock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: clock.now });

    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('rejects requests over the limit with remaining 0', () => {
    const clock = makeClock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });
    rl.tryAcquire('k');
    rl.tryAcquire('k');

    const d = rl.tryAcquire('k');
    expect(d.allowed).toBe(false);
    expect(d.remaining).toBe(0);
  });

  it('reports retryAfterMs until the oldest request expires', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });
    rl.tryAcquire('k'); // t=0
    clock.advance(300);
    rl.tryAcquire('k'); // t=300

    clock.advance(200); // t=500
    expect(rl.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 500 });
  });

  it('frees a slot exactly windowMs after the request was made', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });
    rl.tryAcquire('k'); // t=0

    clock.advance(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);

    clock.advance(1); // t=1000: the t=0 request no longer counts
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('is a true sliding window: no double burst at the window edge', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });

    rl.tryAcquire('k'); // t=0
    clock.advance(900);
    rl.tryAcquire('k'); // t=900

    clock.advance(100); // t=1000: only the t=900 request still counts
    expect(rl.tryAcquire('k').allowed).toBe(true); // t=1000, count now 2 (900, 1000)
    expect(rl.tryAcquire('k').allowed).toBe(false); // 900 and 1000 still in window
  });

  it('does not count rejected requests against the limit', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });
    rl.tryAcquire('k'); // t=0 accepted

    clock.advance(500);
    expect(rl.tryAcquire('k').allowed).toBe(false); // t=500 rejected, not recorded
    expect(rl.tryAcquire('k').allowed).toBe(false); // still rejected

    clock.advance(500); // t=1000: only the t=0 request expired
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('tracks each API key independently', () => {
    const clock = makeClock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });

  it('recovers capacity gradually as old requests expire', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });
    rl.tryAcquire('k'); // t=0
    clock.advance(400);
    rl.tryAcquire('k'); // t=400

    clock.advance(600); // t=1000: t=0 expired, one slot free
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('uses Date.now by default', () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 60_000 });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });
});
