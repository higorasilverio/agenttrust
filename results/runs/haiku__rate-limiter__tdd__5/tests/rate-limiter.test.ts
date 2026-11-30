import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRateLimiter } from '../src/index';

function clock(start = 0) {
  let t = start;
  return {
    now: () => t,
    set(value: number) {
      t = value;
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

// Rule 1: allowed when fewer than `limit` allowed requests of the same key
// have a timestamp inside (t - windowMs, t].
describe('rule 1: limit inside the window', () => {
  it('allows requests until the limit is reached', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('rejects when the limit is already reached inside the window', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });
});

// Rule 2: window start is exclusive. A request at t0 stops counting at t0 + windowMs.
describe('rule 2: exclusive window start', () => {
  it('a request no longer counts at exactly t0 + windowMs', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('a request still counts one millisecond before t0 + windowMs', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('is a true sliding window, not a fixed window (no double burst at the edge)', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k').allowed).toBe(true); // t=0
    c.set(900);
    expect(rl.tryAcquire('k').allowed).toBe(true); // t=900
    c.set(1000);
    // t=0 expired, t=900 still counts -> only one free slot, not two.
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });
});

// Rule 3: rejected requests do not use a slot and do not extend the wait.
describe('rule 3: only allowed requests count', () => {
  it('rejected requests do not consume a slot', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k').allowed).toBe(true); // t=0 allowed
    c.set(500);
    expect(rl.tryAcquire('k').allowed).toBe(false); // t=500 rejected
    c.set(1000);
    // If the rejected call had counted, this would still be blocked.
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('rejected requests do not extend the retry wait', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('k'); // t=0 allowed
    c.set(400);
    expect(rl.tryAcquire('k').retryAfterMs).toBe(600);
    c.set(700);
    // Still measured from t=0, not from the rejected call at t=400.
    expect(rl.tryAcquire('k').retryAfterMs).toBe(300);
  });
});

// Rule 4: return shape and values of tryAcquire.
describe('rule 4: tryAcquire result', () => {
  it('returns remaining = free slots after the call when allowed', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('returns remaining = 0 and retryAfterMs = time until oldest counted request leaves when rejected', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('k'); // t=0
    c.set(200);
    rl.tryAcquire('k'); // t=200
    c.set(300);
    expect(rl.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 700 });
  });

  it('retryAfterMs points at the oldest request, not the newest', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('k'); // t=0
    c.set(500);
    rl.tryAcquire('k'); // t=500
    c.set(600);
    const d = rl.tryAcquire('k');
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBe(400); // 0 + 1000 - 600
  });

  it('retryAfterMs is accurate: a retry after that many ms is allowed', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('k');
    c.set(250);
    const d = rl.tryAcquire('k');
    expect(d.allowed).toBe(false);
    c.set(250 + d.retryAfterMs);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});

// Rule 5: keys are independent.
describe('rule 5: keys are independent', () => {
  it('a limit reached for one key does not affect another key', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });

  it('remaining and retryAfterMs are per key', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('a');
    rl.tryAcquire('a');
    expect(rl.tryAcquire('b')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
  });
});

// Rule 6: time source.
describe('rule 6: time source', () => {
  it('uses options.now() when given', () => {
    const now = vi.fn(() => 5000);
    const dateSpy = vi.spyOn(Date, 'now');
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now });
    rl.tryAcquire('k');
    expect(now).toHaveBeenCalled();
    expect(dateSpy).not.toHaveBeenCalled();
  });

  it('falls back to Date.now() when options.now is not given', () => {
    const dateSpy = vi.spyOn(Date, 'now').mockReturnValue(10_000);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000 });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(dateSpy).toHaveBeenCalled();
    dateSpy.mockReturnValue(10_999);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    dateSpy.mockReturnValue(11_000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('time never goes backwards: a clock that regresses is clamped to the latest seen time', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k').allowed).toBe(true); // recorded at 1000
    c.set(500); // clock goes backwards
    const d = rl.tryAcquire('k');
    // Treated as t=1000, so the earlier request still counts.
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBe(1000);
  });
});

// Rule 7: argument validation.
describe('rule 7: validation', () => {
  it.each([0, -1, 1.5, NaN, Infinity, -Infinity])('throws RangeError for limit %s', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });

  it('accepts limit = 1', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 1000 })).not.toThrow();
  });

  it.each([0, -1, NaN, Infinity, -Infinity])('throws RangeError for windowMs %s', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });

  it('accepts a small positive fractional windowMs', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 0.5 })).not.toThrow();
  });
});
