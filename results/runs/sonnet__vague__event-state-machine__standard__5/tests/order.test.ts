import { describe, it, expect } from 'vitest';
import { canTransition, transition, replay, InvalidTransitionError } from '../src/index';

const ev = (type: any) => ({ type });

describe('order state machine', () => {
  it('allows the happy path', () => {
    expect(replay([ev('pay'), ev('ship'), ev('deliver')])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  it('cancel and refund rules', () => {
    expect(transition('pending', ev('cancel'))).toBe('cancelled');
    expect(transition('paid', ev('refund'))).toBe('refunded');
    expect(transition('delivered', ev('refund'))).toBe('refunded');
    const bad = [
      ['shipped', 'refund'], ['pending', 'refund'], ['paid', 'cancel'], ['shipped', 'cancel'],
      ['pending', 'ship'], ['pending', 'deliver'], ['cancelled', 'pay'], ['refunded', 'refund'],
      ['delivered', 'pay'],
    ] as const;
    for (const [s, t] of bad) {
      expect(canTransition(s, t)).toBe(false);
      expect(() => transition(s, ev(t))).toThrow(InvalidTransitionError);
    }
  });

  it('rejects untrusted data', () => {
    const bads = [null, undefined, 1, 'pay', {}, ev('PAY'), ev('constructor'), ev('__proto__'),
      ev('toString'), ev(null), ev(['pay'])];
    for (const b of bads) {
      expect(() => transition('pending', b as any)).toThrow(InvalidTransitionError);
    }
    expect(() => transition('bogus' as any, ev('pay'))).toThrow(InvalidTransitionError);
    expect(() => transition('constructor' as any, ev('pay'))).toThrow(InvalidTransitionError);
  });

  it('canTransition never throws', () => {
    for (const a of [null, undefined, {}, 'toString', Symbol('x'), '__proto__'] as any[]) {
      expect(canTransition(a, 'pay')).toBe(false);
      expect(canTransition('pending', a)).toBe(false);
    }
  });

  it('error carries state and event', () => {
    expect.assertions(3);
    try {
      transition('pending', ev('ship'));
    } catch (e: any) {
      expect(e.state).toBe('pending');
      expect(e.eventType).toBe('ship');
      expect(e.name).toBe('InvalidTransitionError');
    }
  });

  it('replay edge cases', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([ev('ship')], 'paid').history).toEqual(['paid', 'shipped']);
    expect(() => replay([ev('pay'), ev('pay')])).toThrow(InvalidTransitionError);
    expect(() => replay([], 'nope' as any)).toThrow(InvalidTransitionError);
    expect(() => replay(null as any)).toThrow(InvalidTransitionError);
  });
});
