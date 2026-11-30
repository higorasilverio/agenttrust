import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

function setup(limit = 3, windowMs = 1000) {
  let t = 10_000;
  const rl = createRateLimiter({ limit, windowMs, now: () => t });
  return { rl, set: (x: number) => (t = x), adv: (d: number) => (t += d) };
}

describe('validation', () => {
  const bad: any[] = [
    { limit: 0, windowMs: 1000 }, { limit: -1, windowMs: 1000 }, { limit: 1.5, windowMs: 1000 },
    { limit: NaN, windowMs: 1000 }, { limit: Infinity, windowMs: 1000 }, { limit: '3', windowMs: 1000 },
    { windowMs: 1000 }, { limit: 1, windowMs: 0 }, { limit: 1, windowMs: -5 },
    { limit: 1, windowMs: NaN }, { limit: 1, windowMs: Infinity }, { limit: 1, windowMs: '1000' },
    { limit: 1 }, { limit: 1, windowMs: 1000, now: 5 }, undefined, null,
  ];
  for (const o of bad) {
    it(`throws RangeError for ${String(JSON.stringify(o))}`, () => {
      expect(() => createRateLimiter(o)).toThrow(RangeError);
    });
  }
  it('accepts valid options with default clock', () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 1000 });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
});

describe('limiting', () => {
  it('allows up to limit with decreasing remaining', () => {
    const { rl } = setup(3);
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 1, retryAfterMs: 0 });
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 0, retryAfterMs: 0 });
  });
  it('rejects beyond limit with remaining 0', () => {
    const { rl } = setup(2);
    rl.tryAcquire('k');
    rl.tryAcquire('k');
    const d = rl.tryAcquire('k');
    expect(d.allowed).toBe(false);
    expect(d.remaining).toBe(0);
  });
  it('limit 1 works', () => {
    const { rl } = setup(1);
    expect(rl.tryAcquire('k').remaining).toBe(0);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });
  it('keys are independent', () => {
    const { rl } = setup(1);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('b').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
  it('handles odd keys (empty, __proto__, constructor)', () => {
    const { rl } = setup(1);
    for (const k of ['', '__proto__', 'constructor', 'toString']) {
      expect(rl.tryAcquire(k).allowed).toBe(true);
      expect(rl.tryAcquire(k).allowed).toBe(false);
    }
  });
});

describe('sliding window', () => {
  it('request stops counting exactly windowMs after it was made', () => {
    const { rl, adv } = setup(1, 1000);
    rl.tryAcquire('k');
    adv(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    adv(1);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
  it('no double burst at window edge', () => {
    const { rl, set } = setup(3, 1000);
    set(10_900);
    for (let i = 0; i < 3; i++) expect(rl.tryAcquire('k').allowed).toBe(true);
    set(11_100);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });
  it('requests expire individually, not all at once', () => {
    const { rl, adv } = setup(2, 1000);
    rl.tryAcquire('k');
    adv(400);
    rl.tryAcquire('k');
    adv(600);
    const d = rl.tryAcquire('k');
    expect(d.allowed).toBe(true);
    expect(d.remaining).toBe(0);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });
  it('any window holds at most limit accepted requests', () => {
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
});

describe('rejected requests do not count', () => {
  it('rejections do not extend the block', () => {
    const { rl, adv } = setup(1, 1000);
    rl.tryAcquire('k');
    adv(500);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    adv(499);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    adv(1);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
});

describe('retryAfterMs', () => {
  it('is 0 when allowed', () => {
    const { rl } = setup(2);
    expect(rl.tryAcquire('k').retryAfterMs).toBe(0);
  });
  it('is time until oldest request expires', () => {
    const { rl, adv } = setup(2, 1000);
    rl.tryAcquire('k');
    adv(300);
    rl.tryAcquire('k');
    adv(200);
    expect(rl.tryAcquire('k').retryAfterMs).toBe(500);
  });
  it('waiting retryAfterMs makes next request succeed; one ms less does not', () => {
    const { rl, adv } = setup(2, 1000);
    rl.tryAcquire('k');
    adv(250);
    rl.tryAcquire('k');
    adv(100);
    const d = rl.tryAcquire('k');
    adv(d.retryAfterMs - 1);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    adv(1);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
  it('is positive when rejected', () => {
    const { rl } = setup(1);
    rl.tryAcquire('k');
    expect(rl.tryAcquire('k').retryAfterMs).toBeGreaterThan(0);
  });
});

describe('robustness', () => {
  it('does not break when clock goes backwards', () => {
    const { rl, set } = setup(1, 1000);
    set(5000);
    rl.tryAcquire('k');
    set(4000);
    const d = rl.tryAcquire('k');
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBeLessThanOrEqual(2000);
  });
  it('works with fractional windowMs', () => {
    const { rl, adv } = setup(1, 0.5);
    rl.tryAcquire('k');
    adv(0.25);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    adv(0.25);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });
  it('handles a large limit', () => {
    const { rl } = setup(1000, 1000);
    for (let i = 0; i < 1000; i++) expect(rl.tryAcquire('k').allowed).toBe(true);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });
});
