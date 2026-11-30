import { describe, it, expect, vi } from 'vitest';
import { createRateLimiter } from '../src/index';

function clock(start = 0) {
  let t = start;
  return {
    now: () => t,
    set: (v: number) => {
      t = v;
    },
  };
}

describe('rule 1: sliding window admission', () => {
  it('allows up to `limit` requests per key inside the window and rejects the next one', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
});

describe('rule 2: window start is exclusive', () => {
  it('a request at t0 still counts one ms before t0 + windowMs and stops counting at t0 + windowMs', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('a').allowed).toBe(true); // at t0 = 1000

    c.set(1999);
    expect(rl.tryAcquire('a').allowed).toBe(false); // still inside (1000, 1999]

    c.set(2000);
    expect(rl.tryAcquire('a').allowed).toBe(true); // t0 + windowMs: no longer counted
  });
});

describe('rule 4: tryAcquire result shape', () => {
  it('remaining counts free slots for the key after this call', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 3, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('a').remaining).toBe(2);
    expect(rl.tryAcquire('a').remaining).toBe(1);
    expect(rl.tryAcquire('a').remaining).toBe(0);
  });

  it('remaining is 0 when rejected and retryAfterMs is 0 when allowed', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    const ok = rl.tryAcquire('a');
    expect(ok).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });

    c.set(200);
    const no = rl.tryAcquire('a');
    expect(no.allowed).toBe(false);
    expect(no.remaining).toBe(0);
  });

  it('retryAfterMs is the time until the oldest counted request leaves the window', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 2, windowMs: 1000, now: c.now });

    rl.tryAcquire('a'); // t=0
    c.set(300);
    rl.tryAcquire('a'); // t=300

    c.set(400);
    const no = rl.tryAcquire('a');
    expect(no.allowed).toBe(false);
    // oldest counted is t=0, leaves at t=1000; now=400 => 600ms
    expect(no.retryAfterMs).toBe(600);
  });
});

describe('rule 5: keys are independent', () => {
  it('exhausting one key does not affect another key', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
    expect(rl.tryAcquire('b').remaining).toBe(0);
  });
});

describe('rule 6: clock source', () => {
  it('uses options.now() when given', () => {
    let calls = 0;
    const rl = createRateLimiter({
      limit: 1,
      windowMs: 1000,
      now: () => {
        calls++;
        return 5000;
      },
    });
    rl.tryAcquire('a');
    expect(calls).toBeGreaterThan(0);
  });

  it('falls back to Date.now() when now is not given', () => {
    const spy = vi.spyOn(Date, 'now').mockReturnValue(10_000);
    try {
      const rl = createRateLimiter({ limit: 1, windowMs: 1000 });
      expect(rl.tryAcquire('a').allowed).toBe(true);
      expect(spy).toHaveBeenCalled();
      spy.mockReturnValue(10_999);
      expect(rl.tryAcquire('a').allowed).toBe(false);
      spy.mockReturnValue(11_000);
      expect(rl.tryAcquire('a').allowed).toBe(true);
    } finally {
      spy.mockRestore();
    }
  });

  it('time never goes backwards: a clock reading earlier than the last one is clamped', () => {
    const c = clock(1000);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('a').allowed).toBe(true); // recorded at 1000
    c.set(500); // clock regresses
    const r = rl.tryAcquire('a');
    expect(r.allowed).toBe(false);
    // retry must be measured from the last known time (1000), not 500
    expect(r.retryAfterMs).toBe(1000);
  });
});

describe('rule 7: option validation', () => {
  it.each([1.5, NaN, Infinity, 0, -1])('throws RangeError for limit=%s', (limit) => {
    expect(() => createRateLimiter({ limit, windowMs: 1000 })).toThrow(RangeError);
  });

  it.each([0, -5, NaN, Infinity, -Infinity])('throws RangeError for windowMs=%s', (windowMs) => {
    expect(() => createRateLimiter({ limit: 1, windowMs })).toThrow(RangeError);
  });

  it('accepts a valid limit of 1 and a fractional positive windowMs', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 0.5 })).not.toThrow();
  });
});

describe('rule 3: rejected requests do not use a slot', () => {
  it('rejected requests do not extend the wait', () => {
    const c = clock(0);
    const rl = createRateLimiter({ limit: 1, windowMs: 1000, now: c.now });

    expect(rl.tryAcquire('a').allowed).toBe(true); // slot used at t=0

    c.set(500);
    expect(rl.tryAcquire('a').allowed).toBe(false); // rejected, must not count

    c.set(1000);
    expect(rl.tryAcquire('a').allowed).toBe(true); // freed exactly at t0 + windowMs
  });
});
