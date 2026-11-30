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

describe('createRateLimiter validation', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects limit %s', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });

  it.each([0, -5, NaN, Infinity, -Infinity])('rejects windowMs %s', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });

  it('accepts limit 1 and a positive finite window', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 0.5 })).not.toThrow();
  });
});

describe('tryAcquire basics', () => {
  it('allows up to limit requests and reports remaining', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('rejects with remaining 0 and retryAfterMs until the oldest request leaves', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('k'); // t=1000
    c.set(1300);
    rl.tryAcquire('k'); // t=1300
    c.set(1400);
    expect(rl.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 600 });
  });
});

describe('sliding window semantics', () => {
  it('window start is exclusive: request no longer counts at t0 + windowMs', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k').allowed).toBe(true); // t=0
    c.set(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true); // t0 + windowMs: no longer counted
  });

  it('retryAfterMs is exact: retrying at that moment succeeds', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('k');
    c.set(250);
    const d = rl.tryAcquire('k');
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBe(750);
    c.advance(d.retryAfterMs - 1);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    c.advance(1);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('prevents a double burst at the window edge', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('k'); // 0
    rl.tryAcquire('k'); // 0
    c.set(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    c.set(1000);
    // Only the t=0 requests expire; both slots free up together, not a burst beyond limit.
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('sliding: slots free one at a time as individual timestamps expire', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('k'); // 0
    c.set(500);
    rl.tryAcquire('k'); // 500
    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true); // frees the t=0 slot
    expect(rl.tryAcquire('k').allowed).toBe(false); // 500 and 1000 still in window
    c.set(1500);
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });
});

describe('rejected requests', () => {
  it('do not use a slot or extend the wait', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('k'); // 0 allowed
    c.set(500);
    expect(rl.tryAcquire('k').retryAfterMs).toBe(500);
    c.set(700);
    expect(rl.tryAcquire('k').retryAfterMs).toBe(300); // still anchored to t=0
    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});

describe('keys', () => {
  it('keeps keys independent', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });
});

describe('clock', () => {
  it('uses Date.now when now is not given', () => {
    const original = Date.now;
    let t = 5000;
    Date.now = () => t;
    try {
      const rl = createRateLimiter({ limit: 1, windowMs: 100 });
      expect(rl.tryAcquire('k').allowed).toBe(true);
      expect(rl.tryAcquire('k').retryAfterMs).toBe(100);
      t = 5100;
      expect(rl.tryAcquire('k').allowed).toBe(true);
    } finally {
      Date.now = original;
    }
  });

  it('never goes backwards: a clock regression is clamped to the latest time', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('k'); // 1000
    c.set(500); // clock jumps back
    const d = rl.tryAcquire('k');
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBe(1000); // computed from 1000, not 500
    c.set(1999);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    c.set(2000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});
