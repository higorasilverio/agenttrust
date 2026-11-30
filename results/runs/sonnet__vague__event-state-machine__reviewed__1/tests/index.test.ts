import { describe, it, expect } from 'vitest';
import { canTransition, transition, replay, InvalidTransitionError, OrderState, OrderEventType } from '../src/index';

const states: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const events: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
const allowed: Record<string, OrderState> = {
  'pending:pay': 'paid',
  'pending:cancel': 'cancelled',
  'paid:ship': 'shipped',
  'paid:refund': 'refunded',
  'shipped:deliver': 'delivered',
  'delivered:refund': 'refunded',
};

describe('transitions matrix', () => {
  for (const s of states) {
    for (const e of events) {
      const exp = allowed[`${s}:${e}`];
      it(`${s} + ${e}`, () => {
        expect(canTransition(s, e)).toBe(exp !== undefined);
        if (exp) expect(transition(s, { type: e })).toBe(exp);
        else expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
      });
    }
  }
});

describe('untrusted input', () => {
  const bad: any[] = ['constructor', '__proto__', 'toString', 'hasOwnProperty', '', 'PAY', null, undefined, 1, {}, Symbol('x')];
  it('canTransition never throws and returns false', () => {
    for (const b of bad) {
      expect(canTransition('pending', b)).toBe(false);
      expect(canTransition(b, 'pay')).toBe(false);
    }
  });
  it('transition throws InvalidTransitionError', () => {
    for (const b of bad) {
      expect(() => transition('pending', { type: b })).toThrow(InvalidTransitionError);
      expect(() => transition(b, { type: 'pay' })).toThrow(InvalidTransitionError);
    }
    for (const ev of [null, undefined, 5, 'pay', {}, []] as any[]) {
      expect(() => transition('pending', ev)).toThrow(InvalidTransitionError);
    }
  });
  it('error carries state and event type', () => {
    try {
      transition('pending', { type: 'ship' });
      expect.unreachable();
    } catch (e: any) {
      expect(e.state).toBe('pending');
      expect(e.eventType).toBe('ship');
    }
  });
});

describe('replay', () => {
  it('empty list', () => expect(replay([])).toEqual({ state: 'pending', history: ['pending'] }));
  it('full flow with refund', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }])).toEqual({
      state: 'refunded',
      history: ['pending', 'paid', 'shipped', 'delivered', 'refunded'],
    });
  });
  it('custom initial', () => expect(replay([{ type: 'ship' }], 'paid').state).toBe('shipped'));
  it('throws on invalid event mid-way', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'cancel' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
  });
  it('throws on bad initial or non-array', () => {
    expect(() => replay([], 'bogus' as any)).toThrow(InvalidTransitionError);
    expect(() => replay([], 'constructor' as any)).toThrow(InvalidTransitionError);
    expect(() => replay(null as any)).toThrow(InvalidTransitionError);
    expect(() => replay([null as any])).toThrow(InvalidTransitionError);
  });
  it('accepts frozen input', () => {
    const evs = Object.freeze([{ type: 'pay' as const }]);
    expect(replay(evs).state).toBe('paid');
  });
});
