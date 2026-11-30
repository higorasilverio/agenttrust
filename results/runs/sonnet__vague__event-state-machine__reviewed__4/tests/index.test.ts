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

  it('rejects untrusted data', () => {
    const bads = [null, undefined, 1, 'pay', {}, { type: 'toString' }, { type: '__proto__' }, { type: 'constructor' }, { type: 5 }, { type: 'PAY' }];
    for (const bad of bads) {
      expect(() => transition('pending', bad as any)).toThrow(InvalidTransitionError);
    }
    expect(() => transition('bogus' as any, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('constructor' as any, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('canTransition never throws', () => {
    for (const a of [null, undefined, 1, {}, '__proto__', 'constructor']) {
      expect(canTransition(a as any, a as any)).toBe(false);
    }
    expect(canTransition('pending', 'hasOwnProperty' as any)).toBe(false);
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
  it('custom initial', () => {
    expect(replay([{ type: 'ship' }], 'paid')).toEqual({ state: 'shipped', history: ['paid', 'shipped'] });
  });
  it('throws on invalid event', () => {
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }, { type: 'refund' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
  });
  it('throws on bad input', () => {
    expect(() => replay(null as any)).toThrow(InvalidTransitionError);
    expect(() => replay([], 'nope' as any)).toThrow(InvalidTransitionError);
    expect(() => replay([null as any])).toThrow(InvalidTransitionError);
  });
});
