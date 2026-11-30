import { describe, it, expect } from 'vitest';
import { canTransition } from '../src/index';

describe('canTransition', () => {
  it('allows the normal flow and the allowed branches', () => {
    expect(canTransition('pending', 'pay')).toBe(true);
    expect(canTransition('paid', 'ship')).toBe(true);
    expect(canTransition('shipped', 'deliver')).toBe(true);
    expect(canTransition('pending', 'cancel')).toBe(true);
    expect(canTransition('paid', 'refund')).toBe(true);
    expect(canTransition('delivered', 'refund')).toBe(true);
  });

  it('rejects everything else', () => {
    expect(canTransition('pending', 'ship')).toBe(false);
    expect(canTransition('pending', 'refund')).toBe(false);
    expect(canTransition('paid', 'cancel')).toBe(false);
    expect(canTransition('shipped', 'refund')).toBe(false);
    expect(canTransition('shipped', 'cancel')).toBe(false);
    expect(canTransition('cancelled', 'pay')).toBe(false);
    expect(canTransition('refunded', 'refund')).toBe(false);
  });

  it('never throws on untrusted input', () => {
    const bad: any[] = [undefined, null, 42, {}, 'toString', '__proto__', 'constructor', 'hasOwnProperty'];
    for (const s of bad) {
      for (const e of bad) {
        expect(canTransition(s, e)).toBe(false);
      }
    }
    expect(canTransition('pending', 'pay')).toBe(true);
  });
});
