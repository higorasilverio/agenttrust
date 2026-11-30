import { describe, it, expect } from 'vitest';
import { transition, InvalidTransitionError } from '../src/index';

describe('transition', () => {
  it('returns the next state for valid events', () => {
    expect(transition('pending', { type: 'pay' })).toBe('paid');
    expect(transition('pending', { type: 'cancel' })).toBe('cancelled');
    expect(transition('paid', { type: 'ship' })).toBe('shipped');
    expect(transition('paid', { type: 'refund' })).toBe('refunded');
    expect(transition('shipped', { type: 'deliver' })).toBe('delivered');
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
  });

  it('throws InvalidTransitionError with state and eventType', () => {
    try {
      transition('pending', { type: 'ship' });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      expect((err as InvalidTransitionError).state).toBe('pending');
      expect((err as InvalidTransitionError).eventType).toBe('ship');
    }
  });

  it('throws InvalidTransitionError for malformed data', () => {
    const events: any[] = [
      null, undefined, 'pay', 42, {}, { type: 1 },
      { type: 'constructor' }, { type: '__proto__' }, { type: 'PAY' },
    ];
    for (const ev of events) {
      expect(() => transition('pending', ev), JSON.stringify(ev)).toThrow(InvalidTransitionError);
    }
    expect(() => transition('bogus' as any, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition(undefined as any, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('rejects terminal states', () => {
    expect(() => transition('cancelled', { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('refunded', { type: 'refund' })).toThrow(InvalidTransitionError);
  });
});
