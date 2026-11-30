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
    { limit: '5', windowMs: 100 },
    { limit: 5, windowMs: 0 },
    { limit: 5, windowMs: -10 },
    { limit: 5, windowMs: NaN },
    { limit: 5, windowMs: Infinity },
    { limit: 5, windowMs: '100' },
    { limit: 5 },
    { windowMs: 100 },
    { limit: 5, windowMs: 100, now: 'x' },
    undefined,
    null,
  ];
  for (const o of bad) {
    it(`throws RangeError for ${JSON.stringify(o)}`, () => {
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
  it('allows up to limit and reports remaining', () => {
    const { rl } = setup(3, 1000);
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
    expect(rl.tryAcquire('k').remaining).toBe(1);
    expect(rl.tryAcquire('k').remaining).toBe(0);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('rejected has remaining 0 and retryAfterMs until oldest expires', () => {
    const { rl, adv } = setup(2, 1000);
    rl.tryAcquire('k');
    adv(300);
    rl.tryAcquire('k');
    adv(200);
    expect(rl.tryAcquire('k')).toEqual({ allowed: false, remaining: 0, retryAfterMs: 500 });
  });

  it('keys are independent', () => {
    const { rl } = setup(1, 1000);
    expect(rl.tryAcquire('a').allowed).toBe(true);
    expect(rl.tryAcquire('b').allowed).toBe(true);
    expect(rl.tryAcquire('a').allowed).toBe(false);
  });

  it('special keys work (__proto__, empty, constructor)', () => {
    const { rl } = setup(1, 1000);
    for (const k of ['__proto__', '', 'constructor', 'toString']) {
      expect(rl.tryAcquire(k).allowed).toBe(true);
      expect(rl.tryAcquire(k).allowed).toBe(false);
    }
  });
});

describe('sliding window', () => {
  it('request stops counting exactly windowMs after', () => {
    const { rl, adv } = setup(1, 1000);
    rl.tryAcquire('k');
    adv(999);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    adv(1);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('waiting retryAfterMs then retrying succeeds', () => {
    const { rl, adv } = setup(1, 1000);
    rl.tryAcquire('k');
    adv(400);
    const d = rl.tryAcquire('k');
    expect(d.retryAfterMs).toBe(600);
    adv(d.retryAfterMs);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('no double burst at window edge', () => {
    const { rl, adv } = setup(3, 1000);
    adv(900);
    for (let i = 0; i < 3; i++) expect(rl.tryAcquire('k').allowed).toBe(true);
    adv(200);
    for (let i = 0; i < 3; i++) expect(rl.tryAcquire('k').allowed).toBe(false);
  });

  it('requests free up one by one', () => {
    const { rl, adv } = setup(2, 1000);
    rl.tryAcquire('k');
    adv(500);
    rl.tryAcquire('k');
    adv(500);
    expect(rl.tryAcquire('k')).toMatchObject({ allowed: true, remaining: 0 });
    expect(rl.tryAcquire('k').allowed).toBe(false);
    adv(500);
    expect(rl.tryAcquire('k')).toMatchObject({ allowed: true, remaining: 0 });
  });

  it('rejected requests do not count', () => {
    const { rl, adv } = setup(1, 1000);
    rl.tryAcquire('k');
    adv(500);
    rl.tryAcquire('k');
    rl.tryAcquire('k');
    adv(500);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('remaining after expiry reflects only live requests', () => {
    const { rl, adv } = setup(3, 100);
    rl.tryAcquire('k');
    rl.tryAcquire('k');
    adv(100);
    expect(rl.tryAcquire('k')).toEqual({ allowed: true, remaining: 2, retryAfterMs: 0 });
  });

  it('fractional windowMs works', () => {
    const { rl, adv } = setup(1, 0.5);
    rl.tryAcquire('k');
    adv(0.25);
    expect(rl.tryAcquire('k').allowed).toBe(false);
    adv(0.25);
    expect(rl.tryAcquire('k').allowed).toBe(true);
  });

  it('limiters are independent instances', () => {
    const a = setup(1, 1000);
    const b = setup(1, 1000);
    a.rl.tryAcquire('k');
    expect(b.rl.tryAcquire('k').allowed).toBe(true);
  });

  it('clock stepping backwards does not allow more than limit', () => {
    const { rl, set } = setup(2, 1000);
    set(5000);
    rl.tryAcquire('k');
    rl.tryAcquire('k');
    set(4000);
    expect(rl.tryAcquire('k').allowed).toBe(false);
  });
});
