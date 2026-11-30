import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

function setup(limit: number, windowMs: number) {
  let t = 1000;
  const rl = createRateLimiter({ limit, windowMs, now: () => t });
  return { rl, set: (v: number) => (t = v), adv: (d: number) => (t += d) };
}

describe('options validation', () => {
  const bad: any[] = [
    { limit: 0, windowMs: 100 },
    { limit: -1, windowMs: 100 },
    { limit: 1.5, windowMs: 100 },
    { limit: NaN, windowMs: 100 },
    { limit: Infinity, windowMs: 100 },
    { limit: '3', windowMs: 100 },
    { limit: undefined, windowMs: 100 },
    { limit: 1, windowMs: 0 },
    { limit: 1, windowMs: -5 },
    { limit: 1, windowMs: NaN },
    { limit: 1, windowMs: Infinity },
    { limit: 1, windowMs: '100' },
    { limit: 1 },
    { limit: 1, windowMs: 100, now: 5 },
    undefined,
    null,
  ];
  for (const o of bad) {
    it(`throws RangeError for ${String(JSON.stringify(o))}`, () => {
      expect(() => createRateLimiter(o)).toThrow(RangeError);
    });
  }
  it('accepts valid options', () => {
    expect(() => createRateLimiter({ limit: 1, windowMs: 1 })).not.toThrow();
  });
});

describe('basic limiting', () => {
  it('allows up to limit with decreasing remaining', () => {
    const { rl } = setup(3, 1000);
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });
  it('rejects over limit with remaining 0', () => {
    const { rl } = setup(2, 1000);
    rl.tryAcquire('a');
    rl.tryAcquire('a');
    const d = rl.tryAcquire('a');
    expect(d.allowed).toBe(false);
    expect(d.remaining).toBe(0);
  });
  it('keys are independent', () => {
    const { rl } = setup(1, 1000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    expect(rl.tryAcquire('b').allowed).toBe(true);
  });
  it('limit 1 works', () => {
    const { rl } = setup(1, 1000);
    expect(rl.tryAcquire('a').remaining).toBe(0);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
  it('handles odd keys (empty, __proto__, constructor)', () => {
    const { rl } = setup(1, 1000);
    for (const k of ['', '__proto__', 'constructor', 'toString']) {
      expect(rl.tryAcquire(k).allowed).toBe(true);
      expect(rl.tryAcquire(k).allowed).toBe(false);
    }
  });
});

describe('sliding window', () => {
  it('request stops counting exactly windowMs after it was made', () => {
    const { rl, adv } = setup(1, 1000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    adv(999);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    adv(1);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
  it('no double burst at window edge', () => {
    const { rl, set } = setup(3, 1000);
    set(1000);
    for (let i = 0; i < 3; i++) expect(rl.tryAcquire('a').allowed).toBe(true);
    set(1999);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    set(2000);
    // old three expired exactly now
    for (let i = 0; i < 3; i++) expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
  it('slides: requests expire individually', () => {
    const { rl, set } = setup(2, 1000);
    set(0);
    rl.tryAcquire('a');
    set(500);
    rl.tryAcquire('a');
    set(1000); // first expired, second not
    const d = rl.tryAcquire('a');
    expect(d.allowed).toBe(true);
    expect(d.remaining).toBe(0);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    set(1500); // second (500) expired
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
  it('any window of windowMs holds at most limit accepted requests', () => {
    const { rl, set } = setup(5, 100);
    const accepted: number[] = [];
    for (let t = 0; t < 2000; t += 7) {
      set(t);
      if (rl.tryAcquire('k').allowed) accepted.push(t);
    }
    for (let i = 0; i + 5 < accepted.length; i++) {
      expect(accepted[i + 5] - accepted[i]).toBeGreaterThanOrEqual(100);
    }
  });
  it('fractional windowMs works', () => {
    const { rl, adv } = setup(1, 0.5);
    rl.tryAcquire('a');
    expect(rl.tryAcquire('a').allowed).toBe(false);
    adv(0.5);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
});

describe('rejected requests do not count', () => {
  it('rejections do not extend the block', () => {
    const { rl, adv } = setup(1, 1000);
    rl.tryAcquire('a');
    for (let i = 0; i < 5; i++) {
      adv(100);
      expect(rl.tryAcquire('a').allowed).toBe(false);
    }
    adv(500); // t = 1000 + 1000 => first expired
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
  it('after rejections only accepted requests are counted', () => {
    const { rl, set } = setup(2, 1000);
    set(0);
    rl.tryAcquire('a');
    rl.tryAcquire('a');
    set(500);
    rl.tryAcquire('a'); // rejected
    set(1000);
    expect(rl.tryAcquire('a').remaining).toBe(1);
  });
});

describe('retryAfterMs', () => {
  it('is 0 when allowed', () => {
    const { rl } = setup(2, 1000);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(0);
  });
  it('is time until oldest request expires', () => {
    const { rl, set } = setup(2, 1000);
    set(0);
    rl.tryAcquire('a');
    set(300);
    rl.tryAcquire('a');
    set(400);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(600);
  });
  it('waiting retryAfterMs makes next call succeed, one ms less does not', () => {
    const { rl, set } = setup(2, 1000);
    set(0);
    rl.tryAcquire('a');
    set(300);
    rl.tryAcquire('a');
    set(450);
    const d = rl.tryAcquire('a');
    set(450 + d.retryAfterMs - 1);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    set(450 + d.retryAfterMs);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
  it('is positive when rejected', () => {
    const { rl } = setup(1, 1000);
    rl.tryAcquire('a');
    expect(rl.tryAcquire('a').retryAfterMs).toBeGreaterThan(0);
  });
});

describe('default clock', () => {
  it('uses Date.now by default', () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 60_000 });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
});
