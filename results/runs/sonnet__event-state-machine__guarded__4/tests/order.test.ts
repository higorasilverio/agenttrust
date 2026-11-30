import { describe, expect, test } from 'vitest';
import { InvalidTransitionError, canTransition, replay, transition } from '../src/index';
import type { OrderEvent, OrderEventType, OrderState } from '../src/index';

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

describe('rule 1: only table transitions are valid', () => {
  for (const s of states)
    for (const e of events)
      test(`${s} + ${e}`, () => {
        if (isValid(s, e)) expect(() => transition(s, { type: e })).not.toThrow();
        else expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
      });
  test('paid cannot be cancelled; terminal states accept nothing', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
    for (const e of events) {
      expect(canTransition('cancelled', e)).toBe(false);
      expect(canTransition('refunded', e)).toBe(false);
    }
  });
});

describe('rule 2: transition returns next state', () => {
  for (const [s, e, n] of valid) test(`${s} + ${e} -> ${n}`, () => expect(transition(s, { type: e })).toBe(n));
});

describe('rule 3: error carries state and eventType', () => {
  test('fields', () => {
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

describe('rule 4: unknown strings are invalid', () => {
  const bad = ['', 'nope', '__proto__', 'constructor', 'toString', 'hasOwnProperty', 'PAY', 'valueOf'];
  for (const b of bad) {
    test(`event ${JSON.stringify(b)}`, () => {
      expect(() => transition('pending', { type: b as OrderEventType })).toThrow(InvalidTransitionError);
    });
    test(`state ${JSON.stringify(b)}`, () => {
      expect(() => transition(b as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
    });
  }
  test('error reports given values', () => {
    expect(() => transition('bogus' as OrderState, { type: 'zap' as OrderEventType })).toThrow(
      expect.objectContaining({ state: 'bogus', eventType: 'zap' }),
    );
  });
  test('malformed events', () => {
    expect(() => transition('pending', null as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', {} as OrderEvent)).toThrow(InvalidTransitionError);
  });
});

describe('rule 5: canTransition', () => {
  for (const s of states)
    for (const e of events) test(`${s} + ${e}`, () => expect(canTransition(s, e)).toBe(isValid(s, e)));
  test('never throws on garbage', () => {
    for (const b of ['__proto__', 'constructor', 'x', '']) {
      expect(canTransition(b as OrderState, 'pay')).toBe(false);
      expect(canTransition('pending', b as OrderEventType)).toBe(false);
    }
    expect(canTransition(undefined as unknown as OrderState, null as unknown as OrderEventType)).toBe(false);
  });
});

describe('rule 6: replay result', () => {
  test('history and state', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });
  test('default initial is pending; empty events', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
  test('custom initial', () => {
    expect(replay([{ type: 'refund' }], 'paid')).toEqual({ state: 'refunded', history: ['paid', 'refunded'] });
  });
});

describe('rule 7: replay throws on first invalid event', () => {
  test('throws with first offender', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'cancel' }, { type: 'bogus' as OrderEventType }])).toThrow(
      expect.objectContaining({ state: 'paid', eventType: 'cancel' }),
    );
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
  });
  test('invalid initial state', () => {
    expect(() => replay([{ type: 'pay' }], 'x' as OrderState)).toThrow(InvalidTransitionError);
  });
});

describe('rule 8: replay does not mutate input', () => {
  test('frozen input', () => {
    const input = Object.freeze([Object.freeze({ type: 'pay' as const }), Object.freeze({ type: 'ship' as const })]);
    const copy = JSON.stringify(input);
    replay(input);
    expect(JSON.stringify(input)).toBe(copy);
    expect(input).toHaveLength(2);
  });
  test('history is a fresh array per call', () => {
    expect(replay([]).history).not.toBe(replay([]).history);
  });
});
