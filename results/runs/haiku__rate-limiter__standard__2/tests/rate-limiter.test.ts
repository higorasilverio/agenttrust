import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

function clock(start = 1000) {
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

describe('createRateLimiter validation', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('rejects limit %s', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });

  it.each([0, -5, NaN, Infinity, -Infinity])('rejects windowMs %s', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });

  it('accepts valid options', () => {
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

  it('rejects with remaining 0 and retryAfterMs until oldest leaves the window', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    rl.tryAcquire('a'); // t=1000
    c.advance(300);
    rl.tryAcquire('a'); // t=1300
    c.advance(200); // t=1500
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 500 });
  });

  it('uses Date.now when no clock is given', () => {
    const spy = vitestSpyOnDateNow(5000);
    try {
      const rl = createRateLimiter({ limit: 1, windowMs: 100 });
      expect(rl.tryAcquire('a').allowed).toBe(true);
      expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 100 });
    } finally {
      spy.restore();
    }
  });
});

describe('sliding window semantics', () => {
  it('window start is exclusive: a request no longer counts at t0 + windowMs', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true); // t0 = 1000
    c.set(1999);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    c.set(2000); // t0 + windowMs
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('prevents a double burst at the window edge', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true); // 0
    c.set(999);
    expect(rl.tryAcquire('a').allowed).toBe(true); // 999
    c.set(1000); // t=0 left the window (exclusive start); t=999 still counts
    expect(rl.tryAcquire('a').allowed).toBe(true);
    // Window (0, 1000] now holds 999 and 1000 -> full
    expect(rl.tryAcquire('a').allowed).toBe(false);
    c.set(1999); // 999 has left the window; 1000 still counts -> one slot free
    expect(rl.tryAcquire('a').allowed).toBe(true);
    c.set(2000); // 1000 has left; 1999 counts -> one slot free
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false); // 1999, 2000 full
  });

  it('slots free up gradually as old requests expire', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    rl.tryAcquire('a'); // 0
    c.set(400);
    rl.tryAcquire('a'); // 400
    c.set(700);
    rl.tryAcquire('a'); // 700
    c.set(1000); // 0 expired, 400 and 700 still count
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
    // now counted: 400, 700, 1000 -> reject; oldest is 400 -> leaves at 1400
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 400 });
  });
});

describe('rule 3: rejected requests do not count', () => {
  it('rejected requests do not extend the wait', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('a'); // 0 allowed
    c.set(500);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    c.set(1000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });

  it('retryAfterMs is not extended by rejected calls', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('a');
    c.set(300);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(700);
    c.set(600);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(400);
  });
});

describe('rule 5: keys are independent', () => {
  it('limits are tracked per key', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
    expect(rl.tryAcquire('b').allowed).toBe(false);
  });
});

describe('rule 6: time never goes backwards', () => {
  it('a clock that moves backwards is clamped to the latest time seen', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    rl.tryAcquire('a'); // 1000
    c.set(500); // clock regresses
    // Treated as 1000, so still inside the window.
    expect(rl.tryAcquire('a')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 1000 });
    c.set(2000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
});

// Minimal helper to stub Date.now without extra dependencies.
function vitestSpyOnDateNow(value: number) {
  const original = Date.now;
  Date.now = () => value;
  return {
    restore: () => {
      Date.now = original;
    },
  };
}
