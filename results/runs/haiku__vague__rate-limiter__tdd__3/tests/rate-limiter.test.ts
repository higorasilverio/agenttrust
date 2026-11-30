import { describe, it, expect, vi, afterEach } from 'vitest';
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

afterEach(() => {
  vi.restoreAllMocks();
});

describe('allowing requests within the limit', () => {
  it('allows the first request and reports remaining capacity', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
  });

  it('allows exactly `limit` requests inside one window', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    const third = rl.tryAcquire('k');
    expect(third).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('rejects the request after the limit is reached', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('k');
    rl.tryAcquire('k');
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('tracks limits independently per API key', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });
});

describe('rejected responses', () => {
  it('reports remaining 0 and the wait until the oldest request expires', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('k'); // t=0
    c.set(300);
    rl.tryAcquire('k'); // t=300
    c.set(400);
    expect(rl.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 600 });
  });
});

describe('sliding window', () => {
  it('stops counting a request exactly windowMs after it was made', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k').allowed).toBe(true); // t=0
    c.set(999);
    expect(rl.tryAcquire('k').allowed).toBe(false); // still counted at t=999
    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true); // expired exactly at t=1000
  });

  it('does not allow a double burst at the window edge', () => {
    // Fixed window of 1000ms would allow 2 requests at t=999 and 2 at t=1000.
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(500);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(900);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    c.set(1000); // t=500 and t=900 are both still counted
    expect(rl.tryAcquire('k').allowed).toBe(false);
    c.set(1500); // t=500 expires exactly at 500 + 1000
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(1501); // t=900 and t=1500 still counted
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('frees exactly one slot per expired request', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('k'); // t=0
    c.set(100);
    rl.tryAcquire('k'); // t=100
    c.set(1000);
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });
});

describe('rejected requests do not count', () => {
  it('a rejected request does not extend the window', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('k'); // t=0
    c.set(500);
    rl.tryAcquire('k'); // t=500
    c.set(600);
    expect(rl.tryAcquire('k').allowed).toBe(false); // rejected at t=600
    c.set(1000);
    // If the rejection had counted, a slot would not free until t=1600.
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(1500);
    // Only the t=1000 request is counted now; t=500 expired at 1500.
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});

describe('default clock', () => {
  it('uses Date.now when no clock is provided', () => {
    const spy = vi.spyOn(Date, 'now').mockReturnValue(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000 });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    spy.mockReturnValue(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});

describe('option validation', () => {
  const bad: Array<[string, unknown]> = [
    ['limit 0', { limit: 0, windowMs: 1000 }],
    ['negative limit', { limit: -1, windowMs: 1000 }],
    ['fractional limit', { limit: 1.5, windowMs: 1000 }],
    ['NaN limit', { limit: NaN, windowMs: 1000 }],
    ['Infinity limit', { limit: Infinity, windowMs: 1000 }],
    ['windowMs 0', { limit: 1, windowMs: 0 }],
    ['negative windowMs', { limit: 1, windowMs: -5 }],
    ['NaN windowMs', { limit: 1, windowMs: NaN }],
    ['Infinity windowMs', { limit: 1, windowMs: Infinity }],
  ];

  for (const [name, opts] of bad) {
    it(`throws RangeError for ${name}`, () => {
      expect(() => createRateLimiter(opts as any)).toThrow(RangeError);
    });
  }

  it('accepts valid options without throwing', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 1 })).not.toThrow();
  });
});
