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

  it('throws InvalidTransitionError for impossible transitions', () => {
    expect(() => transition('pending', { type: 'ship' })).toThrow(InvalidTransitionError);
    expect(() => transition('shipped', { type: 'refund' })).toThrow(InvalidTransitionError);
    expect(() => transition('cancelled', { type: 'pay' })).toThrow(InvalidTransitionError);
    try {
      transition('pending', { type: 'ship' });
    } catch (e) {
      expect((e as InvalidTransitionError).state).toBe('pending');
      expect((e as InvalidTransitionError).eventType).toBe('ship');
    }
  });

  it('throws InvalidTransitionError for untrusted data', () => {
    const events: unknown[] = [
      null, undefined, 5, 'pay', {}, { type: 'nope' }, { type: 5 },
      { type: 'constructor' }, { type: '__proto__' }, { type: null },
    ];
    for (const ev of events) {
      expect(() => transition('pending', ev as any)).toThrow(InvalidTransitionError);
    }
    expect(() => transition('bogus' as any, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('constructor' as any, { type: 'name' as any })).toThrow(InvalidTransitionError);
  });
});
