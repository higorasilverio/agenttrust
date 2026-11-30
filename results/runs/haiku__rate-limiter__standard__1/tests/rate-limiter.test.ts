import { describe, expect, it } from 'vitest';
import { createRateLimiter } from '../src/index';

function clock(start = 0) {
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
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });

    rl.tryAcquire('k'); // t=0
    c.set(300);
    rl.tryAcquire('k'); // t=300
    c.set(500);
    expect(rl.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 500 });
  });

  it('uses Date.now when no clock is given', () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 60_000 });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });
});

describe('sliding window semantics', () => {
  it('window start is exclusive: a request no longer counts at t0 + windowMs', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('k').allowed).toBe(true); // t0 = 0
    c.set(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('slides rather than resetting: no double burst at a window edge', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('k').allowed).toBe(true); // t=0
    c.set(600);
    expect(rl.tryAcquire('k').allowed).toBe(true); // t=600
    c.set(900);
    expect(rl.tryAcquire('k').allowed).toBe(false); // t=0 still counts
    c.set(1000);
    // t=0 expired, t=600 still counts: exactly one slot free
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('retryAfterMs points at the moment the oldest counted request leaves', () => {
    const c = clock(100);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    rl.tryAcquire('k'); // t=100
    c.set(400);
    const denied = rl.tryAcquire('k');
    expect(denied.retryAfterMs).toBe(700); // 100 + 1000 - 400
    c.advance(denied.retryAfterMs);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('frees the whole window after enough time passes', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 3, windowMs: 100, now: c.now });

    for (let i = 0; i < 3; i++) rl.tryAcquire('k');
    expect(rl.tryAcquire('k').allowed).toBe(false);
    c.set(500);
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
  });
});

describe('rejected requests', () => {
  it('do not consume a slot or extend the wait', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    rl.tryAcquire('k'); // t=0 allowed
    c.set(200);
    const d1 = rl.tryAcquire('k'); // rejected
    c.set(400);
    const d2 = rl.tryAcquire('k'); // rejected
    expect(d1.retryAfterMs).toBe(800);
    expect(d2.retryAfterMs).toBe(600); // wait is still measured from t=0

    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true); // only the t=0 request was counted
  });
});

describe('keys', () => {
  it('keeps keys independent', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });
});

describe('clock', () => {
  it('never goes backwards: a clock that regresses is clamped', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('k').allowed).toBe(true); // t=1000
    c.set(500); // clock regresses
    const d = rl.tryAcquire('k');
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBe(1000); // measured from t=1000, not 500
  });
});
