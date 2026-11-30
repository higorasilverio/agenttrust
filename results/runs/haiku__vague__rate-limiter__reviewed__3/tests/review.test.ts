import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRateLimiter } from '../src/index';

function clock(start = 0) {
  let t = start;
  return {
    now: () => t,
    set(v: number) {
      t = v;
    },
    advance(ms: number) {
      t += ms;
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('per-key limit', () => {
  it('allows exactly `limit` requests inside one window', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('keeps limits independent per API key', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });
});

describe('remaining', () => {
  it('counts down on accepted requests', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k').remaining).toBe(2);
    expect(rl.tryAcquire('k').remaining).toBe(1);
    expect(rl.tryAcquire('k').remaining).toBe(0);
  });

  it('is 0 on a rejected request', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('k');
    expect(rl.tryAcquire('k').remaining).toBe(0);
  });
});

describe('retryAfterMs', () => {
  it('is 0 when a request is allowed', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('k').retryAfterMs).toBe(0);
  });

  it('is the time until the oldest counted request expires', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('k'); // t=0
    c.set(300);
    rl.tryAcquire('k'); // t=300
    c.set(400);
    const d = rl.tryAcquire('k'); // rejected; oldest (t=0) expires at t=1000
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBe(600);
  });

  it('a request made after waiting retryAfterMs is allowed', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('k');
    c.set(300);
    rl.tryAcquire('k');
    c.set(400);
    const d = rl.tryAcquire('k');
    c.advance(d.retryAfterMs);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});

describe('exact window boundary', () => {
  it('a request still counts one millisecond before windowMs has elapsed', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('k'); // t=0
    c.set(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('a request stops counting exactly windowMs after it was made', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('k'); // t=0
    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});

describe('sliding (not fixed) window', () => {
  it('does not allow a double burst at a fixed-window edge', () => {
    // A fixed window [0,1000) then [1000,2000) would allow 4 here.
    // A sliding window must still reject: the t=900 requests are live at t=1000.
    const c = clock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(900);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('frees a slot as each individual request expires', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('k'); // t=0
    c.set(500);
    rl.tryAcquire('k'); // t=500
    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true); // t=0 expired, t=500 still live
    expect(rl.tryAcquire('k').allowed).toBe(false);
    c.set(1500);
    expect(rl.tryAcquire('k').allowed).toBe(true); // t=500 expired
  });
});

describe('rejected requests do not count', () => {
  it('rejections do not extend the blocking period', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('k'); // t=0 accepted
    c.set(500);
    expect(rl.tryAcquire('k').allowed).toBe(false); // rejected, must not count
    c.set(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    c.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});

describe('invalid options throw RangeError', () => {
  const bad: Array<[string, unknown]> = [
    ['limit 0', { limit: 0, windowMs: 1000 }],
    ['limit negative', { limit: -1, windowMs: 1000 }],
    ['limit fractional', { limit: 1.5, windowMs: 1000 }],
    ['limit NaN', { limit: NaN, windowMs: 1000 }],
    ['limit Infinity', { limit: Infinity, windowMs: 1000 }],
    ['windowMs 0', { limit: 1, windowMs: 0 }],
    ['windowMs negative', { limit: 1, windowMs: -1 }],
    ['windowMs NaN', { limit: 1, windowMs: NaN }],
    ['windowMs Infinity', { limit: 1, windowMs: Infinity }],
    ['now not a function', { limit: 1, windowMs: 1000, now: 5 }],
  ];
  for (const [name, opts] of bad) {
    it(`rejects ${name}`, () => {
      expect(() => createRateLimiter(opts as any)).toThrow(RangeError);
    });
  }

  it('rejects a missing options object with RangeError', () => {
    expect(() => (createRateLimiter as any)(undefined)).toThrow(RangeError);
  });
});

describe('clock', () => {
  it('uses Date.now when no clock is provided', () => {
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
