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
  vi.useRealTimers();
});

describe('rule 1: allowed when fewer than limit requests are inside the window', () => {
  it('allows up to limit requests and rejects the next one', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });
});

describe('rule 2: window start is exclusive', () => {
  it('a request at t0 still counts at t0 + windowMs - 1 and stops counting at t0 + windowMs', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('k').allowed).toBe(true);

    c.set(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);

    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});

describe('rule 3: only allowed requests count', () => {
  it('a rejected request does not use a slot or extend the wait', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('k').allowed).toBe(true); // t=0 counted

    c.set(500);
    expect(rl.tryAcquire('k').allowed).toBe(false); // rejected, must not count

    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true); // t=0 has left the window
  });
});

describe('rule 4: result shape remaining and retryAfterMs', () => {
  it('reports remaining slots and zero retryAfterMs when allowed', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('when rejected, remaining is 0 and retryAfterMs is the time until the oldest counted request leaves', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });

    rl.tryAcquire('k'); // t=0
    c.set(300);
    rl.tryAcquire('k'); // t=300

    c.set(400);
    expect(rl.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 600 });
  });

  it('retryAfterMs uses the oldest counted request, not the newest', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });

    rl.tryAcquire('k'); // t=0
    c.set(200);
    rl.tryAcquire('k'); // t=200

    c.set(900);
    // oldest is t=0, leaves at t=1000 -> 100ms
    expect(rl.tryAcquire('k').retryAfterMs).toBe(100);
  });
});

describe('rule 5: keys are independent', () => {
  it('exhausting one key does not affect another', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });
});

describe('rule 6: clock source', () => {
  it('uses options.now() when given', () => {
    const now = vi.fn(() => 5000);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now });

    rl.tryAcquire('k');
    expect(now).toHaveBeenCalled();
  });

  it('falls back to Date.now() when now is not given', () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000 });

    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);

    vi.setSystemTime(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('time never goes backwards: a clock reading earlier than the last seen time is clamped', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('k').allowed).toBe(true); // at 1000

    c.set(500); // clock regresses
    // clamped to 1000, so the t=1000 request still counts and this is rejected
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });
});

describe('rule 7: argument validation throws RangeError', () => {
  const now = () => 0;

  it.each([0, -1, 1.5, NaN, Infinity])('throws for limit=%s', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000, now })).toThrow(RangeError);
  });

  it.each([0, -1, NaN, Infinity, -Infinity])('throws for windowMs=%s', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs, now })).toThrow(RangeError);
  });

  it('accepts a valid limit of 1 and a positive finite windowMs', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 0.5, now })).not.toThrow();
  });
});
