import { describe, expect, test } from 'vitest';
import { createRateLimiter } from '../src/index';

function clock(start = 0) {
  let time = start;
  return {
    now: () => time,
    set: (value: number) => (time = value),
  };
}

describe('Rule 1: sliding window admission', () => {
  test('rule 1: allows up to limit requests inside the window, rejects the next', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(100);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(200);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(300);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });

  test('rule 1: counts only requests inside (t - windowMs, t] (no fixed-window edge burst)', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    c.set(900);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    // Fixed window [1000, 2000) would reset here; sliding window must not.
    c.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    c.set(1500);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });
});

describe('Rule 2: exclusive window start', () => {
  test('rule 2: a request at t0 no longer counts at exactly t0 + windowMs', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(999);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    c.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('rule 2: a request at t0 still counts at t0 + windowMs - 1', () => {
    const c = clock(50);
    const limiter = createRateLimiter({ limit: 1, windowMs: 100, now: c.now });
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(149);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
  });
});

describe('Rule 3: rejected requests do not count', () => {
  test('rule 3: rejected requests do not consume a slot', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    c.set(10);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    c.set(20);
    expect(limiter.tryAcquire('k').allowed).toBe(false);
    // Only the t=0 request is counted, so it frees at t=1000 regardless of rejections.
    c.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });

  test('rule 3: rejected requests do not extend the wait', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    limiter.tryAcquire('k'); // t=0
    c.set(500);
    expect(limiter.tryAcquire('k').retryAfterMs).toBe(500);
    c.set(900);
    expect(limiter.tryAcquire('k').retryAfterMs).toBe(100);
    c.set(1000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
  });
});

describe('Rule 4: return value', () => {
  test('rule 4: allowed decision reports remaining slots and retryAfterMs 0', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });

  test('rule 4: rejected decision has remaining 0 and retryAfterMs until oldest counted request leaves', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    limiter.tryAcquire('k'); // t=0
    c.set(300);
    limiter.tryAcquire('k'); // t=300
    c.set(400);
    expect(limiter.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 600 });
  });

  test('rule 4: remaining recovers as old requests leave the window', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    limiter.tryAcquire('k'); // t=0
    c.set(600);
    limiter.tryAcquire('k'); // t=600
    c.set(1000);
    // t=0 has left; one slot is in use by t=600.
    expect(limiter.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });
});

describe('Rule 5: keys are independent', () => {
  test('rule 5: exhausting one key does not affect another', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    expect(limiter.tryAcquire('a').allowed).toBe(true);
    expect(limiter.tryAcquire('a').allowed).toBe(false);
    expect(limiter.tryAcquire('b').allowed).toBe(true);
    expect(limiter.tryAcquire('b').allowed).toBe(false);
  });

  test('rule 5: rejections on one key do not change another key remaining/retryAfterMs', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });
    limiter.tryAcquire('a');
    limiter.tryAcquire('a');
    limiter.tryAcquire('a'); // rejected
    expect(limiter.tryAcquire('b')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
  });
});

describe('Rule 6: clock source and monotonic time', () => {
  test('rule 6: uses options.now when given', () => {
    let calls = 0;
    const limiter = createRateLimiter({
      limit: 1,
      windowMs: 1000,
      now: () => {
        calls++;
        return 42;
      },
    });
    limiter.tryAcquire('k');
    expect(calls).toBeGreaterThan(0);
  });

  test('rule 6: falls back to Date.now when now is not given', () => {
    const realNow = Date.now;
    let fake = 1_000_000;
    Date.now = () => fake;
    try {
      const limiter = createRateLimiter({ limit: 1, windowMs: 1000 });
      expect(limiter.tryAcquire('k').allowed).toBe(true);
      expect(limiter.tryAcquire('k').allowed).toBe(false);
      fake += 1000;
      expect(limiter.tryAcquire('k').allowed).toBe(true);
    } finally {
      Date.now = realNow;
    }
  });

  test('rule 6: time never goes backwards; an earlier clock reading is treated as the last seen time', () => {
    const c = clock();
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });
    c.set(5000);
    expect(limiter.tryAcquire('k').allowed).toBe(true);
    // Clock jumps back: must not reopen the window early.
    c.set(1000);
    const d = limiter.tryAcquire('k');
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBe(1000); // request at 5000 leaves at 6000
  });
});

describe('Rule 7: argument validation', () => {
  const ok = { limit: 1, windowMs: 1000 };

  test.each([0, -1, 1.5, NaN, Infinity, -Infinity])('rule 7: rejects limit %s', (limit) => {
    expect(() => createRateLimiter({ ...ok, limit })).toThrow(RangeError);
  });

  test.each([0, -5, NaN, Infinity, -Infinity])('rule 7: rejects windowMs %s', (windowMs) => {
    expect(() => createRateLimiter({ ...ok, windowMs })).toThrow(RangeError);
  });

  test('rule 7: accepts limit 1 and a small positive windowMs', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 0.5 })).not.toThrow();
  });
});
