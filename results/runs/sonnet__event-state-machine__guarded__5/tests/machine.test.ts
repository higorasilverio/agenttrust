import { describe, expect, test } from 'vitest';
import { InvalidTransitionError, canTransition, replay, transition } from '../src/index';
import type { OrderEventType, OrderState } from '../src/index';

const states: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const events: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
const valid: [OrderState, OrderEventType, OrderState][] = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];
const isValid = (s: string, e: string) => valid.some(([a, b]) => a === s && b === e);

describe('rule 1/2: table', () => {
  test.each(valid)('%s + %s -> %s', (s, e, n) => {
    expect(transition(s, { type: e })).toBe(n);
  });
  test('every other combination throws', () => {
    for (const s of states)
      for (const e of events) {
        if (!isValid(s, e)) expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
      }
  });
  test('paid cannot be cancelled; terminal states accept nothing', () => {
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

describe('rule 4: runtime garbage', () => {
  const bad = ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'PAY', '', 'unknown'];
  test.each(bad)('event type %j throws', (b) => {
    expect(() => transition('pending', { type: b as never })).toThrow(InvalidTransitionError);
  });
  test.each(bad)('state %j throws', (b) => {
    expect(() => transition(b as never, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
  test('error reports the bad values', () => {
    let caught: unknown;
    try {
      transition('bogus' as never, { type: 'nope' as never });
    } catch (err) {
      caught = err;
    }
    expect((caught as InvalidTransitionError).state).toBe('bogus');
    expect((caught as InvalidTransitionError).eventType).toBe('nope');
  });
});

describe('rule 5: canTransition', () => {
  test('matches the table for all combinations', () => {
    for (const s of states) for (const e of events) expect(canTransition(s, e)).toBe(isValid(s, e));
  });
  test('never throws on garbage', () => {
    for (const b of ['constructor', '__proto__', 'x', '']) {
      expect(canTransition(b as never, 'pay')).toBe(false);
      expect(canTransition('pending', b as never)).toBe(false);
    }
    expect(canTransition(undefined as never, null as never)).toBe(false);
    expect(canTransition({} as never, 5 as never)).toBe(false);
  });
});

describe('rule 6: replay', () => {
  test('defaults to pending, history includes initial', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });
  test('custom initial', () => {
    expect(replay([{ type: 'refund' }], 'paid')).toEqual({ state: 'refunded', history: ['paid', 'refunded'] });
  });
});

describe('rule 7: replay errors', () => {
  test('throws on first invalid event', () => {
    let caught: unknown;
    try {
      replay([{ type: 'pay' }, { type: 'cancel' }, { type: 'bogus' as never }]);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    expect((caught as InvalidTransitionError).state).toBe('paid');
    expect((caught as InvalidTransitionError).eventType).toBe('cancel');
  });
});

describe('rule 8: replay does not mutate', () => {
  test('input untouched', () => {
    const input = Object.freeze([Object.freeze({ type: 'pay' as const }), Object.freeze({ type: 'ship' as const })]);
    const copy = JSON.stringify(input);
    replay(input);
    expect(JSON.stringify(input)).toBe(copy);
  });
  test('history is a fresh array per call', () => {
    expect(replay([]).history).not.toBe(replay([]).history);
  });
});
