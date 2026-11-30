import { describe, it, expect } from 'vitest';
import { canTransition, transition, replay, InvalidTransitionError } from '../src/index';

describe('canTransition', () => {
  it('allows the normal flow, cancel and refund', () => {
    expect(canTransition('pending', 'pay')).toBe(true);
    expect(canTransition('paid', 'ship')).toBe(true);
    expect(canTransition('shipped', 'deliver')).toBe(true);
    expect(canTransition('pending', 'cancel')).toBe(true);
    expect(canTransition('paid', 'refund')).toBe(true);
    expect(canTransition('delivered', 'refund')).toBe(true);
  });
});

describe('canTransition rejections', () => {
  const states = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'] as const;
  const events = ['pay', 'ship', 'deliver', 'cancel', 'refund'] as const;
  const allowed = new Set([
    'pending:pay', 'paid:ship', 'shipped:deliver', 'pending:cancel', 'paid:refund', 'delivered:refund',
  ]);

  it('rejects every pair not in the allowed set', () => {
    for (const s of states) {
      for (const e of events) {
        expect(canTransition(s, e), `${s}:${e}`).toBe(allowed.has(`${s}:${e}`));
      }
    }
  });

  it('never throws and returns false on untrusted input', () => {
    const bad: unknown[] = ['constructor', '__proto__', 'toString', 'hasOwnProperty', '', null, undefined, 5, {}, [], 'PAY'];
    for (const s of bad) {
      for (const e of bad) {
        expect(canTransition(s as any, e as any)).toBe(false);
      }
    }
    expect(canTransition('constructor' as any, 'name' as any)).toBe(false);
  });
});
