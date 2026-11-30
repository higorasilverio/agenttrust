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
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('rejects with remaining 0 and retryAfterMs until the oldest request leaves', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('a'); // t=1000
    c.advance(300);
    rl.tryAcquire('a'); // t=1300
    c.advance(200); // t=1500
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 500 });
  });
});

describe('sliding window semantics', () => {
  it('window start is exclusive: a request no longer counts at t0 + windowMs', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true); // t0 = 0
    c.set(999);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    c.set(1000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('does not allow a double burst at a fixed-window edge', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('a'); // 0
    rl.tryAcquire('a'); // 0
    c.set(999);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    c.set(1000);
    // Only the t=0 requests expire at 1000; both expire together here.
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });

  it('slides one slot at a time as requests age out', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('a'); // 0
    c.set(400);
    rl.tryAcquire('a'); // 400
    c.set(1000);
    // Only the request at 0 has left the window (1000 - 1000 = 0 is excluded).
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    c.set(1199);
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 201 });
    c.set(1400);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('rejected requests do not use a slot or extend the wait', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('a'); // allowed at 0
    c.set(500);
    const r1 = rl.tryAcquire('a'); // rejected
    expect(r1.retryAfterMs).toBe(500);
    c.set(600);
    const r2 = rl.tryAcquire('a'); // still rejected, wait measured from t=0
    expect(r2.retryAfterMs).toBe(400);
    c.set(1000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
});

describe('keys and clock', () => {
  it('keeps keys independent', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });

  it('never lets time go backwards', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('a'); // recorded at 1000
    c.set(500); // clock regresses
    const r = rl.tryAcquire('a');
    expect(r.allowed).toBe(false);
    expect(r.retryAfterMs).toBe(1000);
  });

  it('uses Date.now when no now option is given', () => {
    const original = Date.now;
    let t = 5000;
    Date.now = () => t;
    try {
      const rl = createRateLimiter({ limit: 1, windowMs: 100 });
      expect(rl.tryAcquire('a').allowed).toBe(true);
      expect(rl.tryAcquire('a').retryAfterMs).toBe(100);
      t = 5100;
      expect(rl.tryAcquire('a').allowed).toBe(true);
    } finally {
      Date.now = original;
    }
  });
});
