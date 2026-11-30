import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRateLimiter } from '../src/index';

// Controllable clock: tests set `t` and pass `clock` as options.now.
function makeClock(start = 0) {
  let t = start;
  return {
    clock: () => t,
    set: (v: number) => {
      t = v;
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('per-key limit', () => {
  it('allows exactly `limit` requests inside the window', () => {
    const c = makeClock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.clock });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('rejects the request after `limit` requests inside the window', () => {
    const c = makeClock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.clock });
    rl.tryAcquire('k');
    rl.tryAcquire('k');
    rl.tryAcquire('k');
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('limits each API key independently', () => {
    const c = makeClock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.clock });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });
});

describe('sliding window', () => {
  it('does not allow a double burst at the window edge', () => {
    // Fixed window would allow 2 at t=999 and 2 more at t=1000.
    const c = makeClock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.clock });
    c.set(0);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('frees a slot exactly windowMs after the request was made', () => {
    const c = makeClock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.clock });
    c.set(0);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('frees slots one by one as each older request expires', () => {
    const c = makeClock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.clock });
    c.set(0);
    rl.tryAcquire('k');
    c.set(300);
    rl.tryAcquire('k');
    c.set(1000); // only the request at t=0 has expired
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    c.set(1300); // request at t=300 expires now
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});

describe('rejected requests', () => {
  it('do not count against the limit', () => {
    const c = makeClock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.clock });
    c.set(0);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(500);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    // If the rejection at t=500 counted, the slot would not free until t=1500.
    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});

describe('remaining', () => {
  it('counts down from limit - 1 on each allowed request', () => {
    const c = makeClock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.clock });
    expect(rl.tryAcquire('k').remaining).toBe(2);
    expect(rl.tryAcquire('k').remaining).toBe(1);
    expect(rl.tryAcquire('k').remaining).toBe(0);
  });

  it('is 0 on a rejected request', () => {
    const c = makeClock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.clock });
    rl.tryAcquire('k');
    expect(rl.tryAcquire('k').remaining).toBe(0);
  });
});

describe('retryAfterMs', () => {
  it('is 0 for an allowed request', () => {
    const c = makeClock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.clock });
    expect(rl.tryAcquire('k').retryAfterMs).toBe(0);
  });

  it('is the time until the oldest counted request expires', () => {
    const c = makeClock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.clock });
    c.set(0);
    rl.tryAcquire('k');
    c.set(300);
    rl.tryAcquire('k');
    c.set(400);
    const d = rl.tryAcquire('k');
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBe(600); // request at t=0 expires at t=1000
  });

  it('is accurate: waiting retryAfterMs makes the next request allowed', () => {
    const c = makeClock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.clock });
    c.set(0);
    rl.tryAcquire('k');
    c.set(300);
    rl.tryAcquire('k');
    c.set(400);
    const d = rl.tryAcquire('k');
    c.set(400 + d.retryAfterMs - 1);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    c.set(400 + d.retryAfterMs - 1 + 1);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});

describe('invalid options throw RangeError', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('limit = %s', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });

  it('limit given as a string throws RangeError', () => {
    expect(() =>
      createRateLimiter({ limit: '5' as unknown as number, windowMs: 1000 }),
    ).toThrow(RangeError);
  });

  it.each([0, -1, NaN, Infinity])('windowMs = %s', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });

  it('missing options object throws RangeError', () => {
    expect(() => createRateLimiter(undefined as unknown as never)).toThrow(RangeError);
  });

  it('non-function `now` throws RangeError', () => {
    expect(() =>
      createRateLimiter({ limit: 1, windowMs: 1000, now: 123 as unknown as () => number }),
    ).toThrow(RangeError);
  });
});

describe('default clock', () => {
  it('uses Date.now when `now` is not provided', () => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000 });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    vi.setSystemTime(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    vi.setSystemTime(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});
