import { describe, it, expect, vi, afterEach } from 'vitest';
import { createRateLimiter } from '../src/index';

// Manual clock so each test controls time exactly.
function makeClock(start = 0) {
  let t = start;
  return {
    now: () => t,
    set: (v: number) => {
      t = v;
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('limit per key within windowMs', () => {
  it('allows exactly `limit` requests inside the window', () => {
    const clock = makeClock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: clock.now });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('rejects the request after `limit` requests in the window', () => {
    const clock = makeClock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: clock.now });
    rl.tryAcquire('k');
    rl.tryAcquire('k');
    rl.tryAcquire('k');
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('keeps limits independent per API key', () => {
    const clock = makeClock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });
});

describe('sliding window expiry', () => {
  it('a request still counts one millisecond before windowMs has elapsed', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });
    rl.tryAcquire('k'); // made at t=0
    clock.set(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('a request stops counting exactly windowMs after it was made', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });
    rl.tryAcquire('k'); // made at t=0
    clock.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('does not allow a double burst at the window edge (sliding, not fixed)', () => {
    // limit 2, window 1000. Requests at 0 and 600.
    // At t=1000 only the request at 0 has expired, so exactly one slot is free.
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });
    expect(rl.tryAcquire('k').allowed).toBe(true); // t=0
    clock.set(600);
    expect(rl.tryAcquire('k').allowed).toBe(true); // t=600
    clock.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true); // frees the t=0 slot
    expect(rl.tryAcquire('k').allowed).toBe(false); // t=600 still counts
  });

  it('expires entries one at a time as they age out', () => {
    // limit 3, window 1000. Requests at 0, 100, 200.
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: clock.now });
    rl.tryAcquire('k');
    clock.set(100);
    rl.tryAcquire('k');
    clock.set(200);
    rl.tryAcquire('k');
    clock.set(1000); // only the t=0 request has expired
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    clock.set(1100); // the t=100 request has now expired
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('a full allowance is available again once the whole window has passed', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });
    rl.tryAcquire('k');
    rl.tryAcquire('k');
    clock.set(5000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });
});

describe('rejected requests do not count', () => {
  it('a rejected request does not extend the block', () => {
    // limit 1, window 1000. Accepted at 0, rejected at 500.
    // Had the rejected request been recorded, it would block until 1500.
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    clock.set(500);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    clock.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('repeated rejections do not consume future capacity', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });
    rl.tryAcquire('k');
    for (let t = 100; t < 1000; t += 100) {
      clock.set(t);
      expect(rl.tryAcquire('k').allowed).toBe(false);
    }
    clock.set(1000);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});

describe('Decision.remaining', () => {
  it('counts down from limit - 1 after each accepted request', () => {
    const clock = makeClock();
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: clock.now });
    expect(rl.tryAcquire('k').remaining).toBe(2);
    expect(rl.tryAcquire('k').remaining).toBe(1);
    expect(rl.tryAcquire('k').remaining).toBe(0);
  });

  it('is 0 when the request is rejected', () => {
    const clock = makeClock();
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });
    rl.tryAcquire('k');
    expect(rl.tryAcquire('k').remaining).toBe(0);
  });

  it('recovers as old requests expire', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });
    rl.tryAcquire('k');
    rl.tryAcquire('k');
    clock.set(1000);
    expect(rl.tryAcquire('k').remaining).toBe(1);
  });
});

describe('Decision.retryAfterMs', () => {
  it('is 0 when the request is allowed', () => {
    const clock = makeClock();
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });
    expect(rl.tryAcquire('k').retryAfterMs).toBe(0);
  });

  it('is the time until the earliest accepted request expires', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });
    rl.tryAcquire('k'); // t=0
    clock.set(300);
    expect(rl.tryAcquire('k').retryAfterMs).toBe(700);
  });

  it('uses the oldest accepted request when several are in the window', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: clock.now });
    rl.tryAcquire('k'); // t=0
    clock.set(400);
    rl.tryAcquire('k'); // t=400
    clock.set(500);
    expect(rl.tryAcquire('k').retryAfterMs).toBe(500); // oldest (t=0) expires at 1000
  });

  it('waiting retryAfterMs makes the next request allowed', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });
    rl.tryAcquire('k');
    clock.set(250);
    const d = rl.tryAcquire('k');
    expect(d.allowed).toBe(false);
    clock.set(250 + d.retryAfterMs);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('waiting one millisecond less than retryAfterMs is still rejected', () => {
    const clock = makeClock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: clock.now });
    rl.tryAcquire('k');
    clock.set(250);
    const d = rl.tryAcquire('k');
    clock.set(250 + d.retryAfterMs - 1);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });
});

describe('invalid options throw RangeError', () => {
  it.each([0, -1, 1.5, NaN, Infinity])('limit %s is rejected', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });

  it.each([0, -1, NaN, Infinity, -Infinity])('windowMs %s is rejected', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });

  it('a non-numeric windowMs is rejected', () => {
    expect(() =>
      createRateLimiter({ limit: 1, windowMs: '1000' as unknown as number }),
    ).toThrow(RangeError);
  });

  it('a non-numeric limit is rejected', () => {
    expect(() =>
      createRateLimiter({ limit: '5' as unknown as number, windowMs: 1000 }),
    ).toThrow(RangeError);
  });

  it('a valid configuration does not throw', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 1 })).not.toThrow();
  });
});

describe('clock', () => {
  it('uses Date.now when no clock is provided', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(0));
    const rl = createRateLimiter({ limit: 1, windowMs: 1000 });
    expect(rl.tryAcquire('k').allowed).toBe(true);
    vi.setSystemTime(new Date(999));
    expect(rl.tryAcquire('k').allowed).toBe(false);
    vi.setSystemTime(new Date(1000));
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});
