import { describe, it, expect } from 'vitest';
import { transition, InvalidTransitionError } from '../src/index';

describe('transition', () => {
  it('returns the next state for valid events', () => {
    expect(transition('pending', { type: 'pay' })).toBe('paid');
    expect(transition('paid', { type: 'ship' })).toBe('shipped');
    expect(transition('shipped', { type: 'deliver' })).toBe('delivered');
    expect(transition('pending', { type: 'cancel' })).toBe('cancelled');
    expect(transition('paid', { type: 'refund' })).toBe('refunded');
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
  });

  it('throws InvalidTransitionError for disallowed transitions', () => {
    expect(() => transition('pending', { type: 'ship' })).toThrow(InvalidTransitionError);
    expect(() => transition('cancelled', { type: 'pay' })).toThrow(InvalidTransitionError);
    try {
      transition('pending', { type: 'ship' });
    } catch (e) {
      expect((e as InvalidTransitionError).state).toBe('pending');
      expect((e as InvalidTransitionError).eventType).toBe('ship');
    }
  });

  it('throws InvalidTransitionError for untrusted data', () => {
    const bad: any[] = [undefined, null, 'pay', 42, {}, { type: 'explode' }, { type: 'toString' }, { type: 42 }, { type: null }];
    for (const e of bad) {
      expect(() => transition('pending', e)).toThrow(InvalidTransitionError);
    }
    expect(() => transition('bogus' as any, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('__proto__' as any, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition(undefined as any, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
});
