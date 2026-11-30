import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

function clock(start = 0) {
  let t = start;
  return {
    now: () => t,
    set: (v: number) => {
      t = v;
    },
    advance: (d: number) => {
      t += d;
    },
  };
}

describe('limit per key', () => {
  it('allows exactly `limit` requests in a window', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });

  it('keeps limits independent per API key', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('b').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(false);
  });
});

describe('sliding window boundary', () => {
  it('a request stops counting exactly windowMs after it was made', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    c.set(999);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    c.set(1000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('does not allow a double burst at the window edge', () => {
    // Fixed window would reset at t=1000 and allow 2 more requests.
    // Sliding window: the requests at 900 still count until t=1900.
    const c = clock(900);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    c.set(1000);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    c.set(1899);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    c.set(1900);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });

  it('frees a slot as each individual request expires', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true); // t=0
    c.set(500);
    expect(rl.tryAcquire('a').allowed).toBe(true); // t=500
    c.set(600);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    c.set(1000); // t=0 request expires, t=500 still counts
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    c.set(1500); // t=500 request expires
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
});

describe('rejected requests', () => {
  it('do not count against the limit', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true); // t=0
    expect(rl.tryAcquire('a').allowed).toBe(true); // t=0
    c.set(500);
    // Several rejections at t=500 must not extend the window.
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    c.set(1000);
    // Both t=0 requests have expired, so 2 new requests are allowed.
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
});

describe('decision fields', () => {
  it('remaining counts down from limit-1 to 0 on allowed requests', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('a rejected request has remaining 0 and a positive retryAfterMs', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('a');
    c.set(200);
    const d = rl.tryAcquire('a');
    expect(d.allowed).toBe(false);
    expect(d.remaining).toBe(0);
    expect(d.retryAfterMs).toBe(800);
  });

  it('retryAfterMs is the time until the oldest accepted request leaves the window', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('a'); // t=0
    c.set(300);
    rl.tryAcquire('a'); // t=300
    c.set(400);
    const d = rl.tryAcquire('a');
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBe(600); // oldest (t=0) leaves at t=1000
  });

  it('waiting retryAfterMs makes the next request succeed', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('a');
    c.set(300);
    rl.tryAcquire('a');
    c.set(400);
    const d = rl.tryAcquire('a');
    expect(d.allowed).toBe(false);
    c.advance(d.retryAfterMs);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('allowed requests have retryAfterMs 0', () => {
    const c = clock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').retryAfterMs).toBe(0);
  });
});

describe('invalid options throw RangeError', () => {
  const base = { windowMs: 1000 };
  it.each([
    ['limit 0', { limit: 0, ...base }],
    ['limit negative', { limit: -1, ...base }],
    ['limit fractional', { limit: 1.5, ...base }],
    ['limit NaN', { limit: NaN, ...base }],
    ['limit Infinity', { limit: Infinity, ...base }],
  ])('%s', (_name, opts) => {
    expect(() => createRateLimiter(opts as any)).toThrow(RangeError);
  });

  it.each([
    ['windowMs 0', { limit: 1, windowMs: 0 }],
    ['windowMs negative', { limit: 1, windowMs: -5 }],
    ['windowMs NaN', { limit: 1, windowMs: NaN }],
    ['windowMs Infinity', { limit: 1, windowMs: Infinity }],
    ['windowMs string', { limit: 1, windowMs: '1000' }],
  ])('%s', (_name, opts) => {
    expect(() => createRateLimiter(opts as any)).toThrow(RangeError);
  });

  it('missing options object throws RangeError', () => {
    expect(() => createRateLimiter(undefined as any)).toThrow(RangeError);
  });

  it('non-function now throws RangeError', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 1000, now: 5 as any })).toThrow(
      RangeError,
    );
  });
});

describe('valid options are accepted', () => {
  it('fractional windowMs is accepted', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 0.5, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    c.set(0.5);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
});
