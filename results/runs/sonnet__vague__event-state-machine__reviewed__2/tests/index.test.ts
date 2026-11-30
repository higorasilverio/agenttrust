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

describe('transitions', () => {
  for (const s of states) {
    for (const e of events) {
      const exp = Object.prototype.hasOwnProperty.call(allowed, `${s}:${e}`) ? allowed[`${s}:${e}`] : undefined;
      it(`${s} + ${e}`, () => {
        expect(canTransition(s, e)).toBe(exp !== undefined);
        if (exp) expect(transition(s, { type: e })).toBe(exp);
        else expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
      });
    }
  }
});

describe('untrusted input', () => {
  const bad: any[] = [null, undefined, 1, 'pay', {}, { type: 'constructor' }, { type: '__proto__' }, { type: 'toString' }, { type: 5 }, { type: 'PAY' }];
  for (const b of bad) {
    it(`rejects ${JSON.stringify(b)}`, () => {
      expect(() => transition('pending', b)).toThrow(InvalidTransitionError);
    });
  }
  it('rejects bad states', () => {
    for (const s of ['constructor', '__proto__', 'nope', null, undefined, 3] as any[]) {
      expect(() => transition(s, { type: 'pay' })).toThrow(InvalidTransitionError);
    }
  });
  it('canTransition never throws', () => {
    for (const s of ['constructor', null, undefined, {}] as any[]) {
      for (const e of ['__proto__', null, undefined, 'hasOwnProperty'] as any[]) {
        expect(canTransition(s, e)).toBe(false);
      }
    }
  });
  it('error carries state and event', () => {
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
  it('empty list', () => expect(replay([])).toEqual({ state: 'pending', history: ['pending'] }));
  it('full flow', () =>
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }])).toEqual({
      state: 'refunded',
      history: ['pending', 'paid', 'shipped', 'delivered', 'refunded'],
    }));
  it('custom initial', () => expect(replay([{ type: 'ship' }], 'paid').state).toBe('shipped'));
  it('throws on invalid event', () =>
    expect(() => replay([{ type: 'pay' }, { type: 'pay' }])).toThrow(InvalidTransitionError));
  it('throws on non-array / bad initial', () => {
    expect(() => replay(null as any)).toThrow(InvalidTransitionError);
    expect(() => replay([], 'bogus' as any)).toThrow(InvalidTransitionError);
  });
});
