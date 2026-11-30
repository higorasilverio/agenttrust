import { describe, expect, test } from 'vitest';
import { InvalidTransitionError, canTransition, replay, transition } from '../src/index';
import type { OrderEvent, OrderEventType, OrderState } from '../src/index';

const states: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const events: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
const table: [OrderState, OrderEventType, OrderState][] = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];
const valid = (s: string, e: string) => table.some(([a, b]) => a === s && b === e);
const bogus = (type: string) => ({ type }) as unknown as OrderEvent;

describe('rules 1 & 2: table / transition returns next state', () => {
  test.each(table)('%s + %s -> %s', (s, e, n) => {
    expect(transition(s, { type: e })).toBe(n);
  });
  test('every other combination is invalid', () => {
    for (const s of states)
      for (const e of events)
        if (!valid(s, e)) expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
  });
  test('paid cannot be cancelled; cancelled/refunded accept nothing', () => {
    expect(() => transition('paid', { type: 'cancel' })).toThrow(InvalidTransitionError);
    for (const e of events) {
      expect(canTransition('cancelled', e)).toBe(false);
      expect(canTransition('refunded', e)).toBe(false);
    }
  });
});

describe('rule 3: error details', () => {
  test('carries state and eventType', () => {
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

describe('rule 4: runtime-lying types', () => {
  const bad = ['', 'foo', 'constructor', 'toString', '__proto__', 'hasOwnProperty', 'PAY'];
  test.each(bad)('unknown event type %j throws', (b) => {
    expect(() => transition('pending', bogus(b))).toThrow(InvalidTransitionError);
  });
  test.each(bad)('unknown state %j throws', (b) => {
    expect(() => transition(b as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
  test('error reports the bad values', () => {
    let caught: unknown;
    try {
      transition('constructor' as OrderState, bogus('toString'));
    } catch (err) {
      caught = err;
    }
    expect((caught as InvalidTransitionError).state).toBe('constructor');
    expect((caught as InvalidTransitionError).eventType).toBe('toString');
  });
});

describe('rule 5: canTransition', () => {
  test('matches the table for all combos', () => {
    for (const s of states) for (const e of events) expect(canTransition(s, e)).toBe(valid(s, e));
  });
  test('never throws on garbage', () => {
    for (const b of ['', 'constructor', '__proto__', 'x']) {
      expect(canTransition(b as OrderState, 'pay')).toBe(false);
      expect(canTransition('pending', b as OrderEventType)).toBe(false);
    }
    expect(canTransition(undefined as never, null as never)).toBe(false);
  });
});

describe('rule 6: replay result', () => {
  test('default initial is pending, history tracks every step', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });
  test('empty events', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
  test('custom initial', () => {
    expect(replay([{ type: 'refund' }], 'delivered')).toEqual({
      state: 'refunded',
      history: ['delivered', 'refunded'],
    });
  });
});

describe('rule 7: replay throws on first invalid event', () => {
  test('throws with the first offender', () => {
    let caught: unknown;
    try {
      replay([{ type: 'pay' }, { type: 'cancel' }, bogus('bogus')]);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    expect((caught as InvalidTransitionError).state).toBe('paid');
    expect((caught as InvalidTransitionError).eventType).toBe('cancel');
  });
  test('invalid initial state throws', () => {
    expect(() => replay([{ type: 'pay' }], 'nope' as OrderState)).toThrow(InvalidTransitionError);
  });
});

describe('rule 8: replay does not mutate input', () => {
  test('frozen input unchanged', () => {
    const input = Object.freeze([Object.freeze({ type: 'pay' as const }), Object.freeze({ type: 'ship' as const })]);
    replay(input);
    expect(input).toEqual([{ type: 'pay' }, { type: 'ship' }]);
  });
  test('history is a fresh array per call', () => {
    expect(replay([]).history).not.toBe(replay([]).history);
  });
});
