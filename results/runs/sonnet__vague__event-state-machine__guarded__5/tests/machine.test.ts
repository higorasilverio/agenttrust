import { describe, expect, test } from 'vitest';
import { InvalidTransitionError, canTransition, replay, transition } from '../src/index';
import type { OrderEventType, OrderState } from '../src/index';

const states: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const events: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
const allowed: Record<string, OrderState> = {
  'pending pay': 'paid',
  'paid ship': 'shipped',
  'shipped deliver': 'delivered',
  'pending cancel': 'cancelled',
  'paid refund': 'refunded',
  'delivered refund': 'refunded',
};

describe('SPEC: valid transitions only (full matrix)', () => {
  for (const s of states) {
    for (const e of events) {
      const exp = allowed[`${s} ${e}`];
      test(`${s} + ${e}`, () => {
        expect(canTransition(s, e)).toBe(exp !== undefined);
        if (exp) expect(transition(s, { type: e })).toBe(exp);
        else expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
      });
    }
  }
});

describe('SPEC: untrusted data', () => {
  const bad: unknown[] = [
    null, undefined, 42, 'pay', {}, { type: 'explode' }, { type: 'constructor' },
    { type: '__proto__' }, { type: 'toString' }, { type: 5 }, { type: null },
  ];
  test('transition throws InvalidTransitionError for bad events', () => {
    for (const b of bad) expect(() => transition('pending', b as never)).toThrow(InvalidTransitionError);
  });
  test('unknown/proto states throw', () => {
    for (const s of ['bogus', 'constructor', '__proto__', '']) {
      expect(() => transition(s as never, { type: 'pay' })).toThrow(InvalidTransitionError);
    }
  });
  test('canTransition never throws, returns false', () => {
    expect(canTransition('bogus' as never, 'pay')).toBe(false);
    expect(canTransition('pending', 'constructor' as never)).toBe(false);
    expect(canTransition(null as never, undefined as never)).toBe(false);
  });
  test('error carries state and eventType', () => {
    expect.assertions(2);
    try {
      transition('pending', { type: 'ship' });
    } catch (e) {
      expect((e as InvalidTransitionError).state).toBe('pending');
      expect((e as InvalidTransitionError).eventType).toBe('ship');
    }
  });
});

describe('SPEC: replay', () => {
  test('defaults to pending, history starts with initial', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });
  test('custom initial state', () => {
    expect(replay([{ type: 'refund' }], 'delivered')).toEqual({
      state: 'refunded',
      history: ['delivered', 'refunded'],
    });
  });
  test('invalid event in list throws', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
    expect(() => replay([null as never])).toThrow(InvalidTransitionError);
  });
  test('invalid initial state or non-array throws', () => {
    expect(() => replay([], 'bogus' as never)).toThrow(InvalidTransitionError);
    expect(() => replay(null as never)).toThrow(InvalidTransitionError);
  });
});
