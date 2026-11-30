import { describe, expect, test } from 'vitest';
import { InvalidTransitionError, canTransition, replay, transition } from '../src/index';
import type { OrderEventType, OrderState } from '../src/index';

const states: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const events: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
const allowed: Record<string, string> = {
  'pending:pay': 'paid',
  'paid:ship': 'shipped',
  'shipped:deliver': 'delivered',
  'pending:cancel': 'cancelled',
  'paid:refund': 'refunded',
  'delivered:refund': 'refunded',
};

describe('full transition matrix (normal flow, cancel, refund, nothing else)', () => {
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
  const bad: unknown[] = ['constructor', '__proto__', 'toString', 'hasOwnProperty', '', 'PAY', 42, null, undefined, {}];

  test('transition throws InvalidTransitionError for bad event types', () => {
    for (const t of bad) {
      expect(() => transition('pending', { type: t } as never)).toThrow(InvalidTransitionError);
    }
  });
  test('transition throws InvalidTransitionError for malformed events', () => {
    for (const ev of [null, undefined, 'pay', 5, {}, []]) {
      expect(() => transition('pending', ev as never)).toThrow(InvalidTransitionError);
    }
  });
  test('transition throws for bad states', () => {
    for (const s of ['constructor', '__proto__', 'nope', null, undefined, 1]) {
      expect(() => transition(s as never, { type: 'pay' })).toThrow(InvalidTransitionError);
    }
  });
  test('canTransition never throws and returns false for garbage', () => {
    for (const s of [...bad, 'pending']) {
      for (const t of bad) expect(canTransition(s as never, t as never)).toBe(false);
    }
    expect(canTransition(Symbol('x') as never, {} as never)).toBe(false);
  });
  test('error carries state and eventType', () => {
    try {
      transition('pending', { type: 'ship' });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(InvalidTransitionError);
      expect((e as InvalidTransitionError).state).toBe('pending');
      expect((e as InvalidTransitionError).eventType).toBe('ship');
    }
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
    expect(replay([{ type: 'ship' }], 'paid')).toEqual({ state: 'shipped', history: ['paid', 'shipped'] });
  });
  test('invalid event anywhere throws', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'cancel' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'bogus' } as never])).toThrow(InvalidTransitionError);
  });
  test('invalid initial state or non-array events throw', () => {
    expect(() => replay([], 'bogus' as never)).toThrow(InvalidTransitionError);
    expect(() => replay(null as never)).toThrow(InvalidTransitionError);
  });
  test('does not mutate input', () => {
    const evs = [{ type: 'pay' as const }];
    replay(evs);
    expect(evs).toEqual([{ type: 'pay' }]);
  });
});
