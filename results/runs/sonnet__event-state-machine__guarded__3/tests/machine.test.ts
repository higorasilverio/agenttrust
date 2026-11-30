import { describe, expect, test } from 'vitest';
import { InvalidTransitionError, canTransition, replay, transition } from '../src/index';
import type { OrderEventType, OrderState } from '../src/index';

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

describe('rule 1/2: table', () => {
  test.each(table)('%s + %s -> %s', (s, e, n) => {
    expect(transition(s, { type: e })).toBe(n);
  });
  test('every other combination is invalid', () => {
    for (const s of states) {
      for (const e of events) {
        if (!valid(s, e)) expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
      }
    }
  });
  test('paid cannot be cancelled; terminal states accept nothing', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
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

describe('rule 4: runtime-lying input', () => {
  const bad = ['__proto__', 'constructor', 'toString', 'hasOwnProperty', 'valueOf', '', 'PAY', 'unknown'];
  test.each(bad)('unknown event type %j throws', (e) => {
    expect(() => transition('pending', { type: e as OrderEventType })).toThrow(InvalidTransitionError);
    expect(() => transition('paid', { type: e as OrderEventType })).toThrow(InvalidTransitionError);
  });
  test.each(bad)('unknown state %j throws', (s) => {
    expect(() => transition(s as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
  test('non-string / missing values throw InvalidTransitionError', () => {
    expect(() => transition('pending', {} as never)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', null as never)).toThrow(InvalidTransitionError);
    expect(() => transition(undefined as never, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
});

describe('rule 5: canTransition', () => {
  test('matches table for all combinations', () => {
    for (const s of states) for (const e of events) expect(canTransition(s, e)).toBe(valid(s, e));
  });
  test('never throws on garbage and returns false', () => {
    const ss = ['__proto__', 'constructor', '', undefined, null, 5];
    const es = ['__proto__', 'constructor', 'pay', undefined, null, {}];
    for (const s of ss) {
      for (const e of es) {
        expect(canTransition(s as never, e as never)).toBe(false);
      }
    }
  });
});

describe('rule 6: replay result', () => {
  test('default initial is pending; history has initial + one per event', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });
  test('custom initial', () => {
    expect(replay([{ type: 'ship' }], 'paid')).toEqual({ state: 'shipped', history: ['paid', 'shipped'] });
  });
});

describe('rule 7: replay throws on first invalid event', () => {
  test('throws with the first offending state/event', () => {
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

describe('rule 8: replay does not mutate input', () => {
  test('events array and objects unchanged', () => {
    const input = Object.freeze([Object.freeze({ type: 'pay' as const }), Object.freeze({ type: 'ship' as const })]);
    const copy = JSON.stringify(input);
    replay(input);
    expect(JSON.stringify(input)).toBe(copy);
  });
});
