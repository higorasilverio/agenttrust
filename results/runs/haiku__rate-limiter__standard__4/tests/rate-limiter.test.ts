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

describe('createRateLimiter', () => {
  it('allows up to limit requests and reports remaining', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 3, windowMs: 100, now: c.now });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('rejects with remaining 0 and retryAfterMs until oldest leaves the window', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 2, windowMs: 100, now: c.now });
    rl.tryAcquire('a'); // t=1000
    c.advance(30);
    rl.tryAcquire('a'); // t=1030
    c.advance(20); // t=1050
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 50 });
  });

  it('window start is exclusive: a request leaves at t0 + windowMs', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 100, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    c.set(99);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    c.set(100);
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  it('retryAfterMs is exact when the oldest request expires', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 100, now: c.now });
    rl.tryAcquire('a');
    c.set(40);
    const d = rl.tryAcquire('a');
    expect(d.retryAfterMs).toBe(60);
    c.set(40 + d.retryAfterMs);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('rejected requests do not consume slots or extend the wait', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 100, now: c.now });
    rl.tryAcquire('a'); // allowed at 0
    c.set(50);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(50); // rejected
    c.set(60);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(40); // still anchored at 0
    c.set(100);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('is a true sliding window (no double burst at window edge)', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 100, now: c.now });
    rl.tryAcquire('a'); // 0
    c.set(90);
    rl.tryAcquire('a'); // 90
    c.set(100);
    // at 100, only the request at 90 is in (0,100]; one slot free
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });

  it('keys are independent', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 100, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });

  it('time never goes backwards: a earlier clock reading is clamped', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 1, windowMs: 100, now: c.now });
    rl.tryAcquire('a'); // 1000
    c.set(500); // clock regresses
    const d = rl.tryAcquire('a');
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBe(100);
  });

  it('falls back to Date.now when now is not given', () => {
    const real = Date.now;
    let t = 5000;
    Date.now = () => t;
    try {
      const rl = createRateLimiter({ limit: 1, windowMs: 10 });
      expect(rl.tryAcquire('a').allowed).toBe(true);
      expect(rl.tryAcquire('a').retryAfterMs).toBe(10);
      t = 5010;
      expect(rl.tryAcquire('a').allowed).toBe(true);
    } finally {
      Date.now = real;
    }
  });

  it.each([
    ['limit 0', { limit: 0, windowMs: 100 }],
    ['limit negative', { limit: -1, windowMs: 100 }],
    ['limit fractional', { limit: 1.5, windowMs: 100 }],
    ['limit NaN', { limit: NaN, windowMs: 100 }],
    ['limit Infinity', { limit: Infinity, windowMs: 100 }],
    ['windowMs 0', { limit: 1, windowMs: 0 }],
    ['windowMs negative', { limit: 1, windowMs: -5 }],
    ['windowMs NaN', { limit: 1, windowMs: NaN }],
    ['windowMs Infinity', { limit: 1, windowMs: Infinity }],
  ])('throws RangeError for %s', (_name, opts) => {
    expect(() => createRateLimiter(opts)).toThrow(RangeError);
  });
});
