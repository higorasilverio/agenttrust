import { describe, it, expect } from 'vitest';
import { transition, InvalidTransitionError } from '../src/index';

describe('transition', () => {
  it.each([
    ['pending', 'pay', 'paid'], ['paid', 'ship', 'shipped'], ['shipped', 'deliver', 'delivered'],
    ['pending', 'cancel', 'cancelled'], ['paid', 'refund', 'refunded'], ['delivered', 'refund', 'refunded'],
  ])('%s + %s -> %s', (s, e, to) => {
    expect(transition(s as any, { type: e } as any)).toBe(to);
  });

  it('throws InvalidTransitionError with state and eventType for invalid moves', () => {
    try {
      transition('pending', { type: 'ship' });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      expect((err as InvalidTransitionError).state).toBe('pending');
      expect((err as InvalidTransitionError).eventType).toBe('ship');
    }
  });

  it('throws InvalidTransitionError for untrusted data', () => {
    const bad = [null, undefined, 'pay', 42, {}, { type: 42 }, { type: 'constructor' }, { type: '__proto__' }, { type: 'fly' }];
    for (const ev of bad) {
      expect(() => transition('pending', ev as any)).toThrow(InvalidTransitionError);
    }
    expect(() => transition('bogus' as any, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition(null as any, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('terminal states reject everything', () => {
    for (const t of ['cancelled', 'refunded'] as const) {
      expect(() => transition(t, { type: 'pay' })).toThrow(InvalidTransitionError);
    }
  });
});
