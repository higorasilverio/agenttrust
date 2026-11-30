import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

function setup(limit: number, windowMs: number) {
  let t = 1000;
  const rl = createRateLimiter({ limit, windowMs, now: () => t });
  return { rl, set: (v: number) => (t = v), adv: (d: number) => (t += d) };
}

describe('options validation', () => {
  const bad: any[] = [
    { limit: 0, windowMs: 1000 },
    { limit: -1, windowMs: 1000 },
    { limit: 1.5, windowMs: 1000 },
    { limit: NaN, windowMs: 1000 },
    { limit: Infinity, windowMs: 1000 },
    { limit: '5', windowMs: 1000 },
    { limit: undefined, windowMs: 1000 },
    { limit: 5, windowMs: 0 },
    { limit: 5, windowMs: -10 },
    { limit: 5, windowMs: NaN },
    { limit: 5, windowMs: Infinity },
    { limit: 5, windowMs: '1000' },
    { limit: 5 },
    { limit: 5, windowMs: 1000, now: 123 },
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

describe('basic behaviour', () => {
  it('allows up to limit and reports remaining', () => {
    const { rl } = setup(3, 1000);
    expect(rl.tryAcquire('a')).toMatchObject({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('a')).toMatchObject({ allowed: true, remaining: 1 });
    expect(rl.tryAcquire('a')).toMatchObject({ allowed: true, remaining: 0 });
  });
  it('rejects beyond limit with remaining 0', () => {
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
    expect(rl.tryAcquire('b').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
  it('handles odd keys (empty, __proto__, constructor)', () => {
    const { rl } = setup(1, 1000);
    for (const k of ['', '__proto__', 'constructor', 'toString']) {
      expect(rl.tryAcquire(k).allowed).toBe(true);
      expect(rl.tryAcquire(k).allowed).toBe(false);
    }
  });
  it('limit 1 works', () => {
    const { rl, adv } = setup(1, 100);
    expect(rl.tryAcquire('a')).toMatchObject({ allowed: true, remaining: 0 });
    expect(rl.tryAcquire('a').allowed).toBe(false);
    adv(100);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
});

describe('sliding window', () => {
  it('request stops counting exactly windowMs after it was made', () => {
    const { rl, adv } = setup(1, 1000);
    rl.tryAcquire('a');
    adv(999);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    adv(1);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
  it('no double burst at window edge', () => {
    const { rl, set } = setup(3, 1000);
    set(1900);
    for (let i = 0; i < 3; i++) expect(rl.tryAcquire('a').allowed).toBe(true);
    set(2100); // fixed window would reset here
    for (let i = 0; i < 3; i++) expect(rl.tryAcquire('a').allowed).toBe(false);
  });
  it('requests expire individually, not all at once', () => {
    const { rl, set } = setup(2, 1000);
    set(0);
    rl.tryAcquire('a');
    set(600);
    rl.tryAcquire('a');
    set(1000); // first expired, second not
    expect(rl.tryAcquire('a')).toMatchObject({ allowed: true, remaining: 0 });
    expect(rl.tryAcquire('a').allowed).toBe(false);
    set(1599);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    set(1600);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
  it('at most limit in any window (randomized vs. model)', () => {
    const limit = 4,
      w = 50;
    const { rl, set } = setup(limit, w);
    const accepted: number[] = [];
    let t = 0;
    let seed = 12345;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let i = 0; i < 2000; i++) {
      t += Math.floor(rnd() * 20);
      set(t);
      const inWin = accepted.filter((x) => x > t - w).length;
      const d = rl.tryAcquire('k');
      expect(d.allowed).toBe(inWin < limit);
      if (d.allowed) {
        accepted.push(t);
        expect(d.remaining).toBe(limit - inWin - 1);
      } else {
        expect(d.remaining).toBe(0);
      }
    }
  });
  it('fractional windowMs works', () => {
    const { rl, adv } = setup(1, 0.5);
    rl.tryAcquire('a');
    adv(0.25);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    adv(0.25);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
});

describe('rejected requests', () => {
  it('do not count against the limit', () => {
    const { rl, adv } = setup(1, 1000);
    rl.tryAcquire('a'); // t=1000
    adv(500);
    for (let i = 0; i < 5; i++) expect(rl.tryAcquire('a').allowed).toBe(false);
    adv(500); // first expires; rejected ones must not extend block
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
});

describe('retryAfterMs', () => {
  it('is 0 when allowed', () => {
    const { rl } = setup(2, 1000);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(0);
  });
  it('is time until oldest request expires when rejected', () => {
    const { rl, adv } = setup(2, 1000);
    rl.tryAcquire('a'); // 1000
    adv(300);
    rl.tryAcquire('a'); // 1300
    adv(200); // 1500
    expect(rl.tryAcquire('a').retryAfterMs).toBe(500);
    adv(499);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(1);
  });
  it('waiting retryAfterMs makes the next request succeed', () => {
    const { rl, adv } = setup(3, 777);
    for (let i = 0; i < 3; i++) {
      rl.tryAcquire('a');
      adv(100);
    }
    const d = rl.tryAcquire('a');
    expect(d.allowed).toBe(false);
    expect(d.retryAfterMs).toBeGreaterThan(0);
    adv(d.retryAfterMs - 1);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    adv(1);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
  it('is a positive integer-friendly number (never negative/NaN)', () => {
    const { rl } = setup(1, 1000);
    rl.tryAcquire('a');
    const d = rl.tryAcquire('a');
    expect(Number.isFinite(d.retryAfterMs)).toBe(true);
    expect(d.retryAfterMs).toBeGreaterThan(0);
  });
});

describe('default clock', () => {
  it('uses Date.now by default', () => {
    const rl = createRateLimiter({ limit: 1, windowMs: 100000 });
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
  it('reads the clock (Date.now) at call time, so it can be faked', () => {
    const orig = Date.now;
    try {
      let t = 5000;
      Date.now = () => t;
      const rl = createRateLimiter({ limit: 1, windowMs: 100 });
      rl.tryAcquire('a');
      t += 100;
      expect(rl.tryAcquire('a').allowed).toBe(true);
    } finally {
      Date.now = orig;
    }
  });
});

describe('robustness', () => {
  it('many keys do not interfere / memory cleanup does not break state', () => {
    const { rl, adv } = setup(1, 100);
    for (let i = 0; i < 1000; i++) rl.tryAcquire('k' + i);
    adv(100);
    for (let i = 0; i < 1000; i++) expect(rl.tryAcquire('k' + i).allowed).toBe(true);
  });
  it('is not affected by clock moving backwards (never exceeds limit)', () => {
    const { rl, set } = setup(2, 1000);
    set(5000);
    rl.tryAcquire('a');
    set(4000);
    rl.tryAcquire('a');
    set(4500);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
});
