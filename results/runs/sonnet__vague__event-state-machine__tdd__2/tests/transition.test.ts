import { describe, it, expect } from 'vitest';
import { transition, InvalidTransitionError } from '../src/index';

describe('transition', () => {
  it('returns the next state', () => {
    expect(transition('pending', { type: 'pay' })).toBe('paid');
    expect(transition('paid', { type: 'ship' })).toBe('shipped');
    expect(transition('shipped', { type: 'deliver' })).toBe('delivered');
    expect(transition('pending', { type: 'cancel' })).toBe('cancelled');
    expect(transition('paid', { type: 'refund' })).toBe('refunded');
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
  });
  it('throws InvalidTransitionError with state and eventType', () => {
    try {
      transition('pending', { type: 'ship' });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(InvalidTransitionError);
      expect((e as InvalidTransitionError).state).toBe('pending');
      expect((e as InvalidTransitionError).eventType).toBe('ship');
    }
  });
  it('rejects terminal states and shipped refunds', () => {
    expect(() => transition('cancelled', { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('refunded', { type: 'refund' })).toThrow(InvalidTransitionError);
    expect(() => transition('shipped', { type: 'refund' })).toThrow(InvalidTransitionError);
  });
  it('rejects untrusted data with InvalidTransitionError', () => {
    const bad: any[] = [null, undefined, 42, 'pay', {}, { type: 'constructor' }, { type: '__proto__' }, { type: 5 }, { type: null }];
    for (const ev of bad) expect(() => transition('pending', ev)).toThrow(InvalidTransitionError);
    for (const s of ['bogus', 'constructor', null, undefined, 3])
      expect(() => transition(s as any, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
});
