import { describe, expect, test } from 'vitest';
import { InvalidTransitionError, canTransition, replay, transition } from '../src/index';
import type { OrderEventType, OrderState } from '../src/index';

const states: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const types: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
const allowed: Record<string, OrderState> = {
  'pending:pay': 'paid',
  'paid:ship': 'shipped',
  'shipped:deliver': 'delivered',
  'pending:cancel': 'cancelled',
  'paid:refund': 'refunded',
  'delivered:refund': 'refunded',
};

describe('transition table', () => {
  test('normal flow pending → paid → shipped → delivered', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]).state).toBe('delivered');
  });
  test('pending can be cancelled', () => {
    expect(transition('pending', { type: 'cancel' })).toBe('cancelled');
  });
  test('paid and delivered can be refunded', () => {
    expect(transition('paid', { type: 'refund' })).toBe('refunded');
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
  });
  test('shipped cannot be refunded; paid cannot be cancelled', () => {
    expect(canTransition('shipped', 'refund')).toBe(false);
    expect(canTransition('paid', 'cancel')).toBe(false);
  });
  test('nothing else is allowed (exhaustive); canTransition agrees with transition', () => {
    for (const s of states) {
      for (const t of types) {
        const expected = allowed[`${s}:${t}`];
        expect(canTransition(s, t)).toBe(expected !== undefined);
        if (expected) expect(transition(s, { type: t })).toBe(expected);
        else expect(() => transition(s, { type: t })).toThrow(InvalidTransitionError);
      }
    }
  });
  test('terminal states accept nothing', () => {
    for (const s of ['cancelled', 'refunded'] as const)
      for (const t of types) expect(canTransition(s, t)).toBe(false);
  });
});

describe('untrusted data', () => {
  test('transition throws InvalidTransitionError with state and eventType', () => {
    let caught: unknown;
    try {
      transition('pending', { type: 'ship' });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    expect((caught as InvalidTransitionError).state).toBe('pending');
    expect((caught as InvalidTransitionError).eventType).toBe('ship');
  });
  test.each(['toString', '__proto__', 'constructor', 'hasOwnProperty', 'PAY', '', 'unknown'])(
    'bogus event type %s is rejected',
    (t) => {
      expect(() => transition('pending', { type: t } as never)).toThrow(InvalidTransitionError);
      expect(canTransition('pending', t as never)).toBe(false);
    },
  );
  test('bogus states are rejected', () => {
    for (const s of ['toString', '__proto__', 'constructor', 'nope', '']) {
      expect(() => transition(s as never, { type: 'pay' })).toThrow(InvalidTransitionError);
      expect(canTransition(s as never, 'pay')).toBe(false);
    }
  });
  test('malformed events and values never crash canTransition', () => {
    for (const e of [null, undefined, 5, 'pay', {}, { type: 1 }, { type: null }, []])
      expect(() => transition('pending', e as never)).toThrow(InvalidTransitionError);
    for (const v of [null, undefined, 1, {}, []]) {
      expect(canTransition(v as never, 'pay')).toBe(false);
      expect(canTransition('pending', v as never)).toBe(false);
    }
  });
});

describe('replay', () => {
  test('starts from pending by default and records history including initial', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }])).toEqual({
      state: 'shipped',
      history: ['pending', 'paid', 'shipped'],
    });
  });
  test('empty events returns initial state', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
  test('custom initial state', () => {
    expect(replay([{ type: 'refund' }], 'delivered')).toEqual({
      state: 'refunded',
      history: ['delivered', 'refunded'],
    });
  });
  test('throws on invalid event in the middle', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
  });
  test('throws on invalid initial state or non-array events', () => {
    expect(() => replay([], 'bogus' as never)).toThrow(InvalidTransitionError);
    expect(() => replay(null as never)).toThrow(InvalidTransitionError);
  });
  test('does not mutate input', () => {
    const events = [{ type: 'pay' as const }];
    replay(events);
    expect(events).toEqual([{ type: 'pay' }]);
  });
});
