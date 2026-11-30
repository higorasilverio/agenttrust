import { describe, it, expect } from 'vitest';
import { canTransition, transition, replay, InvalidTransitionError, type OrderState, type OrderEventType } from '../src/index';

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

  it('rejects untrusted data', () => {
    for (const bad of ['constructor', '__proto__', 'toString', '', 'PAY', 'hasOwnProperty']) {
      expect(canTransition('pending', bad as any)).toBe(false);
      expect(() => transition('pending', { type: bad } as any)).toThrow(InvalidTransitionError);
      expect(canTransition(bad as any, 'pay')).toBe(false);
      expect(() => transition(bad as any, { type: 'pay' })).toThrow(InvalidTransitionError);
    }
    for (const ev of [null, undefined, 5, {}, { type: 1 }, { type: null }] as any[]) {
      expect(() => transition('pending', ev)).toThrow(InvalidTransitionError);
    }
    expect(canTransition(null as any, undefined as any)).toBe(false);
  });

  it('error carries state and event', () => {
    try {
      transition('pending', { type: 'ship' });
      expect.unreachable();
    } catch (e: any) {
      expect(e).toBeInstanceOf(InvalidTransitionError);
      expect(e.state).toBe('pending');
      expect(e.eventType).toBe('ship');
    }
  });
});

describe('replay', () => {
  it('empty', () => expect(replay([])).toEqual({ state: 'pending', history: ['pending'] }));
  it('full flow', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }])).toEqual({
      state: 'refunded',
      history: ['pending', 'paid', 'shipped', 'delivered', 'refunded'],
    });
  });
  it('custom initial', () => expect(replay([{ type: 'ship' }], 'paid').state).toBe('shipped'));
  it('throws on invalid event', () => {
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
  });
  it('throws on invalid initial or non-array', () => {
    expect(() => replay([], 'bogus' as any)).toThrow(InvalidTransitionError);
    expect(() => replay(null as any)).toThrow(InvalidTransitionError);
  });
});
