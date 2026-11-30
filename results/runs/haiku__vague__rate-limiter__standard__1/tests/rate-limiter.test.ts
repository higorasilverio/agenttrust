import { describe, expect, it } from 'vitest';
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

describe('createRateLimiter: validation', () => {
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

describe('createRateLimiter: basic limiting', () => {
  it('allows up to limit requests and then rejects', () => {
    const clock = makeClock(1000);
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

describe('createRateLimiter: sliding window', () => {
  it('a request stops counting exactly windowMs after it was made', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

    expect(rl.tryAcquire('a').allowed).toBe(true);

    clock.set(999);
    expect(rl.tryAcquire('a').allowed).toBe(false);

    clock.set(1000);
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('does not allow a double burst at the window edge', () => {
    // Fixed window of 1000ms with limit 2 would allow 4 requests across t=999/t=1000.
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });

    clock.set(900);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(true);

    clock.set(999);
    expect(rl.tryAcquire('a').allowed).toBe(false);

    clock.set(1000);
    // Both t=900 requests are still live until t=1900, so a fixed window's
    // second burst at t=1000 is correctly rejected.
    expect(rl.tryAcquire('a').allowed).toBe(false);

    clock.set(1900); // both t=900 requests expire together
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });

  it('slides continuously as old requests expire one at a time', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 100, now: clock.now });

    expect(rl.tryAcquire('a').allowed).toBe(true); // t=0
    clock.set(50);
    expect(rl.tryAcquire('a').allowed).toBe(true); // t=50
    clock.set(60);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    clock.set(100); // t=0 expires
    expect(rl.tryAcquire('a').allowed).toBe(true); // t=100, log now [50, 100]
    clock.set(120);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    clock.set(150); // t=50 expires
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
});

describe('createRateLimiter: rejected requests', () => {
  it('rejected requests do not count against the limit', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });

    expect(rl.tryAcquire('a').allowed).toBe(true); // t=0 accepted
    clock.set(500);
    expect(rl.tryAcquire('a').allowed).toBe(false); // rejected, must not be recorded
    expect(rl.tryAcquire('a').allowed).toBe(false);

    clock.set(1000); // only the t=0 request is relevant
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('retryAfterMs reflects when the oldest live request expires', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });

    rl.tryAcquire('a'); // t=0
    clock.set(300);
    rl.tryAcquire('a'); // t=300

    clock.set(400);
    const denied = rl.tryAcquire('a');
    expect(denied.allowed).toBe(false);
    expect(denied.retryAfterMs).toBe(600); // oldest (t=0) expires at t=1000

    clock.set(400 + denied.retryAfterMs);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
});
