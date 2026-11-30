import { describe, expect, test } from 'vitest';
import { InvalidTransitionError, canTransition, replay, transition } from '../src/index';
import type { OrderEventType, OrderState } from '../src/index';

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

describe('full transition matrix (flow, cancel, refund, nothing else)', () => {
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
  const bad: unknown[] = [null, undefined, 42, 'pay', {}, { type: 'explode' }, { type: 5 }, { type: 'constructor' }, { type: '__proto__' }, { type: 'toString' }];
  test('transition rejects malformed events', () => {
    for (const b of bad) {
      expect(() => transition('pending', b as never)).toThrow(InvalidTransitionError);
    }
  });
  test('transition rejects unknown / prototype states', () => {
    for (const s of ['bogus', 'constructor', '__proto__', undefined, null, 1]) {
      expect(() => transition(s as never, { type: 'pay' })).toThrow(InvalidTransitionError);
    }
  });
  test('canTransition never throws and returns false for garbage', () => {
    for (const s of ['bogus', 'constructor', undefined, null, {}, 1]) {
      for (const e of ['bogus', 'toString', '__proto__', undefined, null, {}]) {
        expect(canTransition(s as never, e as never)).toBe(false);
      }
    }
  });
  test('error carries state and eventType', () => {
    let caught: unknown;
    try {
      transition('pending', { type: 'ship' });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    expect((caught as InvalidTransitionError).state).toBe('pending');
    expect((caught as InvalidTransitionError).eventType).toBe('ship');
  });
});

describe('replay', () => {
  test('returns state and history including initial', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });
  test('empty list returns initial', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
  test('custom initial state', () => {
    expect(replay([{ type: 'refund' }], 'delivered')).toEqual({ state: 'refunded', history: ['delivered', 'refunded'] });
  });
  test('throws on invalid event mid-list', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'deliver' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }, null as never])).toThrow(InvalidTransitionError);
  });
  test('throws on invalid initial state or non-array events', () => {
    expect(() => replay([], 'bogus' as never)).toThrow(InvalidTransitionError);
    expect(() => replay(null as never)).toThrow(InvalidTransitionError);
  });
  test('accepts frozen input', () => {
    const evs = Object.freeze([{ type: 'pay' as const }]);
    expect(replay(evs).state).toBe('paid');
  });
});
