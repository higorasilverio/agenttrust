import { describe, it, expect } from 'vitest';
import { canTransition, transition, replay, InvalidTransitionError, OrderState, OrderEventType } from '../src/index';

const states: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const events: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
const allowed: Record<string, string> = {
  'pending:pay': 'paid',
  'pending:cancel': 'cancelled',
  'paid:ship': 'shipped',
  'paid:refund': 'refunded',
  'shipped:deliver': 'delivered',
  'delivered:refund': 'refunded',
};

describe('transitions', () => {
  for (const s of states) {
    for (const e of events) {
      const exp = allowed[`${s}:${e}`];
      it(`${s} + ${e}`, () => {
        expect(canTransition(s, e)).toBe(!!exp);
        if (exp) expect(transition(s, { type: e })).toBe(exp);
        else expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
      });
    }
  }
});

describe('untrusted input', () => {
  it('rejects garbage events', () => {
    const bads = [null, undefined, 5, 'pay', {}, { type: 'constructor' }, { type: '__proto__' }, { type: 'toString' }, { type: 1 }];
    for (const bad of bads) {
      expect(() => transition('pending', bad as any)).toThrow(InvalidTransitionError);
    }
  });
  it('rejects garbage states', () => {
    for (const bad of ['constructor', '__proto__', 'nope', null, undefined]) {
      expect(() => transition(bad as any, { type: 'pay' })).toThrow(InvalidTransitionError);
      expect(canTransition(bad as any, 'pay')).toBe(false);
    }
  });
  it('canTransition never throws', () => {
    expect(canTransition('pending', 'hasOwnProperty' as any)).toBe(false);
    expect(canTransition('pending', null as any)).toBe(false);
  });
  it('error carries state and event type', () => {
    expect.assertions(2);
    try {
      transition('pending', { type: 'ship' });
    } catch (e: any) {
      expect(e.state).toBe('pending');
      expect(e.eventType).toBe('ship');
    }
  });
});

describe('replay', () => {
  it('full flow with history', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });
  it('empty list', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
  it('custom initial', () => {
    expect(replay([{ type: 'refund' }], 'delivered')).toEqual({ state: 'refunded', history: ['delivered', 'refunded'] });
  });
  it('throws on invalid event mid-list', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'cancel' }])).toThrow(InvalidTransitionError);
  });
  it('throws on bad input', () => {
    expect(() => replay(null as any)).toThrow(InvalidTransitionError);
    expect(() => replay([], 'bogus' as any)).toThrow(InvalidTransitionError);
    expect(() => replay([null as any])).toThrow(InvalidTransitionError);
  });
});
