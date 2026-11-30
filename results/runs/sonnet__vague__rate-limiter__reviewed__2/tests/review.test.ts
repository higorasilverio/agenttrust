import { describe, it, expect } from 'vitest';
import { createRateLimiter } from '../src/index';

function setup(limit = 3, windowMs = 1000) {
  let t = 10_000;
  const rl = createRateLimiter({ limit, windowMs, now: () => t });
  return { rl, adv: (d: number) => (t += d) };
}

describe('allow/remaining', () => {
  it('allows up to limit and counts remaining down', () => {
    const { rl } = setup(3);
    expect(rl.tryAcquire('a')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('a').remaining).toBe(1);
    expect(rl.tryAcquire('a').remaining).toBe(0);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
  it('limit 1 works', () => {
    const { rl } = setup(1);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
  it('keys are independent', () => {
    const { rl } = setup(1);
    rl.tryAcquire('a');
    expect(rl.tryAcquire('b').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });
  it('odd keys behave as normal keys', () => {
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
    rl.tryAcquire('a');
    adv(999);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    adv(1);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
  it('no double burst at the window edge', () => {
    const { rl, adv } = setup(3, 1000);
    adv(900);
    for (let i = 0; i < 3; i++) expect(rl.tryAcquire('a').allowed).toBe(true);
    adv(200);
    for (let i = 0; i < 3; i++) expect(rl.tryAcquire('a').allowed).toBe(false);
  });
  it('requests expire individually', () => {
    const { rl, adv } = setup(2, 1000);
    rl.tryAcquire('a');
    adv(500);
    rl.tryAcquire('a');
    adv(500);
    expect(rl.tryAcquire('a')).toMatchObject({ allowed: true, remaining: 0 });
    expect(rl.tryAcquire('a').allowed).toBe(false);
    adv(500);
    expect(rl.tryAcquire('a')).toMatchObject({ allowed: true, remaining: 0 });
  });
  it('never more than limit accepted in any window (stress)', () => {
    const { rl, adv } = setup(5, 100);
    const accepted: number[] = [];
    let t = 10_000;
    for (let i = 0; i < 500; i++) {
      const step = (i * 7) % 23;
      adv(step);
      t += step;
      if (rl.tryAcquire('a').allowed) accepted.push(t);
    }
    expect(accepted.length).toBeGreaterThan(10);
    for (let i = 0; i + 5 < accepted.length; i++) {
      expect(accepted[i + 5] - accepted[i]).toBeGreaterThanOrEqual(100);
    }
  });
});

describe('rejections', () => {
  it('rejected requests do not count', () => {
    const { rl, adv } = setup(1, 1000);
    rl.tryAcquire('a');
    adv(500);
    for (let i = 0; i < 10; i++) rl.tryAcquire('a');
    adv(500);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
  it('rejected decision has remaining 0', () => {
    const { rl } = setup(1);
    rl.tryAcquire('a');
    expect(rl.tryAcquire('a').remaining).toBe(0);
  });
});

describe('retryAfterMs', () => {
  it('is time until oldest request expires', () => {
    const { rl, adv } = setup(2, 1000);
    rl.tryAcquire('a');
    adv(300);
    rl.tryAcquire('a');
    adv(200);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(500);
  });
  it('waiting retryAfterMs succeeds, one ms less does not', () => {
    const { rl, adv } = setup(1, 1000);
    rl.tryAcquire('a');
    adv(100);
    const d = rl.tryAcquire('a');
    expect(d.retryAfterMs).toBe(900);
    adv(d.retryAfterMs - 1);
    expect(rl.tryAcquire('a').allowed).toBe(false);
    adv(1);
    expect(rl.tryAcquire('a').allowed).toBe(true);
  });
  it('is 0 when allowed', () => {
    const { rl } = setup(2);
    expect(rl.tryAcquire('a').retryAfterMs).toBe(0);
  });
  it('is positive when rejected', () => {
    const { rl } = setup(1);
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

describe('invalid options throw RangeError', () => {
  const bad: [string, any][] = [
    ['limit 0', { limit: 0, windowMs: 1000 }],
    ['limit negative', { limit: -1, windowMs: 1000 }],
    ['limit fraction', { limit: 1.5, windowMs: 1000 }],
    ['limit NaN', { limit: NaN, windowMs: 1000 }],
    ['limit Infinity', { limit: Infinity, windowMs: 1000 }],
    ['limit string', { limit: '3', windowMs: 1000 }],
    ['limit missing', { windowMs: 1000 }],
    ['windowMs 0', { limit: 1, windowMs: 0 }],
    ['windowMs negative', { limit: 1, windowMs: -5 }],
    ['windowMs NaN', { limit: 1, windowMs: NaN }],
    ['windowMs Infinity', { limit: 1, windowMs: Infinity }],
    ['windowMs string', { limit: 1, windowMs: '1000' }],
    ['windowMs missing', { limit: 1 }],
    ['now not function', { limit: 1, windowMs: 1000, now: 5 }],
    ['null options', null],
    ['undefined options', undefined],
  ];
  for (const [name, o] of bad) {
    it(name, () => {
      expect(() => createRateLimiter(o)).toThrow(RangeError);
    });
  }
});
