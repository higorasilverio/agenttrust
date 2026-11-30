import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRateLimiter } from '../src/index';

function clock(start = 0) {
  let t = start;
  return {
    now: () => t,
    set: (value: number) => {
      t = value;
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

// Rule 1: allowed when fewer than `limit` allowed requests of the same key are in (t - windowMs, t].
describe('rule 1: sliding window admission', () => {
  it('allows requests until the limit is reached within the window', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('allows again once old requests slide out of the window', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k').allowed).toBe(true); // t=0
    c.set(500);
    expect(rl.tryAcquire('k').allowed).toBe(true); // t=500
    c.set(900);
    expect(rl.tryAcquire('k').allowed).toBe(false); // window (-100,900] holds 0 and 500
    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true); // t=0 has left, only 500 counts
  });

  it('does not treat a fixed window edge as a reset (no double burst at the boundary)', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(900);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(1000); // a fixed window would reset here; sliding window must not
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });
});

// Rule 2: window start is exclusive. A request at t0 stops counting at t0 + windowMs.
describe('rule 2: exclusive window start', () => {
  it('still counts a request one millisecond before t0 + windowMs', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('no longer counts a request exactly at t0 + windowMs', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});

// Rule 3: rejected requests do not use a slot and do not extend the wait.
describe('rule 3: only allowed requests count', () => {
  it('does not let rejected requests consume a slot', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 100, now: c.now });
    expect(rl.tryAcquire('k').allowed).toBe(true); // t=0 counted
    c.set(50);
    expect(rl.tryAcquire('k').allowed).toBe(false); // rejected, not counted
    c.set(100);
    expect(rl.tryAcquire('k').allowed).toBe(true); // only t=0 matters, it expired
  });

  it('does not extend retryAfterMs when rejected requests keep arriving', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('k'); // t=0 allowed
    c.set(300);
    expect(rl.tryAcquire('k').retryAfterMs).toBe(700);
    c.set(600);
    expect(rl.tryAcquire('k').retryAfterMs).toBe(400); // still tied to t=0
  });
});

// Rule 4: return shape, remaining and retryAfterMs.
describe('rule 4: decision shape', () => {
  it('returns remaining as free slots after an allowed call', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('returns remaining 0 and retryAfterMs until the oldest counted request leaves when rejected', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('k'); // t=0
    c.set(200);
    rl.tryAcquire('k'); // t=200
    c.set(400);
    expect(rl.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 600 });
  });

  it('restores remaining as old requests expire', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('k'); // t=0
    c.set(600);
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 }); // t=600
    c.set(1000);
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 }); // t=0 gone, t=600 counted
  });
});

// Rule 5: keys are independent.
describe('rule 5: keys are independent', () => {
  it('limits each key separately', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });

  it('reports remaining and retryAfterMs per key', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('a');
    rl.tryAcquire('a');
    expect(rl.tryAcquire('b')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
  });
});

// Rule 6: time source. now() when given, else Date.now(); time never goes backwards.
describe('rule 6: clock', () => {
  it('uses options.now() when provided', () => {
    const now = vi.fn(() => 5000);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now });
    rl.tryAcquire('k');
    expect(now).toHaveBeenCalled();
  });

  it('falls back to Date.now() when now is not given', () => {
    vi.useFakeTimers();
    vi.setSystemTime(10_000);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000 });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    vi.setSystemTime(10_500);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    vi.setSystemTime(11_000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('never goes backwards: a clock reading earlier than a previous one is clamped', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k').allowed).toBe(true); // t=1000
    c.set(500); // clock regresses
    const d = rl.tryAcquire('k');
    expect(d.allowed).toBe(false); // treated as t=1000, still in window
    expect(d.retryAfterMs).toBe(1000);
  });
});

// Rule 7: argument validation.
describe('rule 7: validation', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('throws RangeError for limit %s', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });

  it.each([0, -1, NaN, Infinity, -Infinity])('throws RangeError for windowMs %s', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });

  it('accepts a valid configuration', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 0.5 })).not.toThrow();
  });
});
