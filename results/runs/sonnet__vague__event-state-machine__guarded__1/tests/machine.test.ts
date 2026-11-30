import { describe, expect, test } from 'vitest';
import { canTransition, InvalidTransitionError, replay, transition, type OrderEventType, type OrderState } from '../src/index';

const states: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const events: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
const allowed: Record<string, OrderState> = {
  'pending:pay': 'paid',
  'paid:ship': 'shipped',
  'shipped:deliver': 'delivered',
  'pending:cancel': 'cancelled',
  'paid:refund': 'refunded',
  'delivered:refund': 'refunded',
};

describe('transition table (normal flow, cancel, refund, nothing else)', () => {
  for (const s of states) {
    for (const e of events) {
      const exp = allowed[`${s}:${e}`];
      test(`${s} + ${e}`, () => {
        expect(canTransition(s, e)).toBe(exp !== undefined);
        if (exp) expect(transition(s, { type: e })).toBe(exp);
        else expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
      });
    }
  }
});

describe('untrusted data', () => {
  const bad: any[] = [null, undefined, {}, { type: 'hack' }, { type: 'toString' }, { type: '__proto__' }, { type: 5 }, { type: null }, 'pay', 42];
  test('transition throws InvalidTransitionError', () => {
    for (const b of bad) expect(() => transition('pending', b)).toThrow(InvalidTransitionError);
    expect(() => transition('bogus' as any, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('constructor' as any, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition(null as any, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
  test('canTransition never throws and returns false', () => {
    const ss: any[] = [null, undefined, 'x', 'toString', 1, {}];
    const es: any[] = [null, undefined, 'x', 'hasOwnProperty', '__proto__', 1, {}];
    for (const s of ss) for (const e of es) expect(canTransition(s, e)).toBe(false);
  });
  test('error carries state and event type', () => {
    const err = (() => {
      try {
        transition('pending', { type: 'ship' });
      } catch (e) {
        return e as InvalidTransitionError;
      }
    })();
    expect(err).toBeInstanceOf(InvalidTransitionError);
    expect(err!.state).toBe('pending');
    expect(err!.eventType).toBe('ship');
    expect(err!.name).toBe('InvalidTransitionError');
  });
});

describe('replay', () => {
  test('defaults to pending, history starts with initial', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }])).toEqual({
      state: 'refunded',
      history: ['pending', 'paid', 'shipped', 'delivered', 'refunded'],
    });
  });
  test('custom initial state', () => {
    expect(replay([{ type: 'deliver' }], 'shipped')).toEqual({ state: 'delivered', history: ['shipped', 'delivered'] });
  });
  test('invalid event throws', () => {
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
    expect(() => replay([null as any])).toThrow(InvalidTransitionError);
  });
  test('invalid initial state or non-array throws', () => {
    expect(() => replay([], 'bogus' as any)).toThrow(InvalidTransitionError);
    expect(() => replay(null as any)).toThrow(InvalidTransitionError);
  });
});
