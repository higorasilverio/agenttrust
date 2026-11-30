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

describe('rule 1 & 2: table', () => {
  test.each(valid)('%s + %s -> %s', (s, e, n) => {
    expect(transition(s, { type: e })).toBe(n);
  });
  test('every other combination is invalid', () => {
    for (const s of states)
      for (const e of events) {
        if (isValid(s, e)) continue;
        expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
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
    let err: unknown;
    try {
      transition('pending', { type: 'ship' });
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(InvalidTransitionError);
    expect((err as InvalidTransitionError).state).toBe('pending');
    expect((err as InvalidTransitionError).eventType).toBe('ship');
  });
});

describe('rule 4: runtime garbage', () => {
  const bad = ['toString', '__proto__', 'constructor', 'hasOwnProperty', 'valueOf', '', 'PAY', 'unknown'];
  test.each(bad)('event type %s throws', (b) => {
    expect(() => transition('pending', { type: b as never })).toThrow(InvalidTransitionError);
  });
  test.each(bad)('state %s throws', (b) => {
    expect(() => transition(b as never, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
  test('error reports given values', () => {
    let err: unknown;
    try {
      transition('bogus' as never, { type: 'zap' as never });
    } catch (e) {
      err = e;
    }
    expect((err as InvalidTransitionError).state).toBe('bogus');
    expect((err as InvalidTransitionError).eventType).toBe('zap');
  });
  test('null/undefined event throws InvalidTransitionError', () => {
    expect(() => transition('pending', null as never)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', undefined as never)).toThrow(InvalidTransitionError);
  });
});

describe('rule 5: canTransition', () => {
  test('matches table for all combinations', () => {
    for (const s of states) for (const e of events) expect(canTransition(s, e)).toBe(isValid(s, e));
  });
  test('never throws on garbage', () => {
    for (const b of ['toString', '__proto__', 'constructor', '', 'x'])
      expect(canTransition(b as never, b as never)).toBe(false);
    expect(canTransition('pending', 'constructor' as never)).toBe(false);
    expect(canTransition(null as never, undefined as never)).toBe(false);
    expect(canTransition({} as never, 5 as never)).toBe(false);
  });
});

describe('rule 6: replay', () => {
  test('default initial and history', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }])).toEqual({
      state: 'shipped',
      history: ['pending', 'paid', 'shipped'],
    });
  });
  test('empty events', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
  test('custom initial', () => {
    expect(replay([{ type: 'deliver' }, { type: 'refund' }], 'shipped')).toEqual({
      state: 'refunded',
      history: ['shipped', 'delivered', 'refunded'],
    });
  });
});

describe('rule 7: replay throws on first invalid', () => {
  test('throws with the offending state/event', () => {
    let err: unknown;
    try {
      replay([{ type: 'pay' }, { type: 'cancel' }, { type: 'ship' }]);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(InvalidTransitionError);
    expect((err as InvalidTransitionError).state).toBe('paid');
    expect((err as InvalidTransitionError).eventType).toBe('cancel');
  });
});

describe('rule 8: replay does not mutate', () => {
  test('input untouched', () => {
    const input = Object.freeze([Object.freeze({ type: 'pay' as const }), Object.freeze({ type: 'ship' as const })]);
    const copy = JSON.parse(JSON.stringify(input));
    const r = replay(input);
    expect(input).toEqual(copy);
    r.history.push('cancelled');
    expect(replay(input).history).toHaveLength(3);
  });
});
