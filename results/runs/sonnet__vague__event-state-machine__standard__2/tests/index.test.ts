import { describe, it, expect } from 'vitest';
import { canTransition, transition, replay, InvalidTransitionError } from '../src/index';

const ev = (type: string) => ({ type }) as any;

describe('transitions', () => {
  it('allows the normal flow', () => {
    expect(transition('pending', ev('pay'))).toBe('paid');
    expect(transition('paid', ev('ship'))).toBe('shipped');
    expect(transition('shipped', ev('deliver'))).toBe('delivered');
  });
  it('allows cancel and refunds', () => {
    expect(transition('pending', ev('cancel'))).toBe('cancelled');
    expect(transition('paid', ev('refund'))).toBe('refunded');
    expect(transition('delivered', ev('refund'))).toBe('refunded');
  });
  it('rejects everything else', () => {
    const states = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
    const types = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
    const ok = new Set(['pending:pay', 'pending:cancel', 'paid:ship', 'paid:refund', 'shipped:deliver', 'delivered:refund']);
    for (const s of states) for (const t of types) {
      const allowed = ok.has(`${s}:${t}`);
      expect(canTransition(s as any, t as any)).toBe(allowed);
      if (!allowed) expect(() => transition(s as any, ev(t))).toThrow(InvalidTransitionError);
    }
  });
  it('rejects untrusted input with InvalidTransitionError', () => {
    const bads = [null, undefined, 5, 'pay', {}, { type: 'constructor' }, { type: '__proto__' }, { type: 'toString' }, { type: 1 }, { type: 'PAY' }];
    for (const bad of bads) {
      expect(() => transition('pending', bad as any)).toThrow(InvalidTransitionError);
    }
    expect(() => transition('constructor' as any, ev('pay'))).toThrow(InvalidTransitionError);
    expect(() => transition('__proto__' as any, ev('pay'))).toThrow(InvalidTransitionError);
  });
  it('canTransition never throws', () => {
    for (const a of [null, undefined, 1, {}, 'constructor', '__proto__']) {
      expect(canTransition(a as any, 'pay')).toBe(false);
      expect(canTransition('pending', a as any)).toBe(false);
    }
  });
  it('error carries state and eventType', () => {
    try {
      transition('shipped', ev('pay'));
      expect.unreachable();
    } catch (e: any) {
      expect(e.state).toBe('shipped');
      expect(e.eventType).toBe('pay');
    }
  });
});

describe('replay', () => {
  it('returns state and history', () => {
    expect(replay([ev('pay'), ev('ship'), ev('deliver')])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });
  it('handles empty events and custom initial', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([ev('ship')], 'paid')).toEqual({ state: 'shipped', history: ['paid', 'shipped'] });
  });
  it('throws on invalid event, initial state or non-array', () => {
    expect(() => replay([ev('ship')])).toThrow(InvalidTransitionError);
    expect(() => replay([ev('pay'), ev('pay')])).toThrow(InvalidTransitionError);
    expect(() => replay([], 'bogus' as any)).toThrow(InvalidTransitionError);
    expect(() => replay(null as any)).toThrow(InvalidTransitionError);
    expect(() => replay([null as any])).toThrow(InvalidTransitionError);
  });
});
