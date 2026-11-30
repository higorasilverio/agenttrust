import { expect, test } from 'vitest';
import { InvalidTransitionError, canTransition, replay, transition } from '../src/index';
import type { OrderEvent, OrderEventType, OrderState } from '../src/index';

const STATES: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const EVENTS: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
const VALID: [OrderState, OrderEventType, OrderState][] = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];
const isValid = (state: OrderState, type: OrderEventType) => VALID.some(([from, event]) => from === state && event === type);
// Strings that exist as inherited properties on plain JavaScript objects.
const INHERITED_KEYS = ['toString', 'constructor', 'valueOf', 'hasOwnProperty', '__proto__'];

function captureError(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
}

test('rule 2: every transition in the table returns the next state', () => {
  for (const [state, type, next] of VALID) expect(transition(state, { type })).toBe(next);
});

test('rules 1, 3: every combination outside the table throws InvalidTransitionError', () => {
  for (const state of STATES) {
    for (const type of EVENTS) {
      if (isValid(state, type)) continue;
      expect(() => transition(state, { type }), `${state} + ${type}`).toThrow(InvalidTransitionError);
    }
  }
});

test('rule 1: a paid order cannot be cancelled', () => {
  expect(() => transition('paid', { type: 'cancel' })).toThrow(InvalidTransitionError);
  expect(canTransition('paid', 'cancel')).toBe(false);
});

test('rule 1: cancelled and refunded accept no event', () => {
  for (const state of ['cancelled', 'refunded'] as const) {
    for (const type of EVENTS) {
      expect(canTransition(state, type), `${state} + ${type}`).toBe(false);
      expect(() => transition(state, { type }), `${state} + ${type}`).toThrow(InvalidTransitionError);
    }
  }
});

test('rule 3: the error carries the state and the event type', () => {
  const error = captureError(() => transition('shipped', { type: 'pay' }));

  expect(error).toBeInstanceOf(InvalidTransitionError);
  expect(error).toBeInstanceOf(Error);
  expect((error as InvalidTransitionError).state).toBe('shipped');
  expect((error as InvalidTransitionError).eventType).toBe('pay');
});

test('rule 4: an unknown event type throws InvalidTransitionError', () => {
  for (const type of ['explode', '', 'PAY']) {
    expect(() => transition('pending', { type } as unknown as OrderEvent), `"${type}"`).toThrow(InvalidTransitionError);
  }
});

test('rule 4: event types that are inherited object keys throw InvalidTransitionError', () => {
  for (const state of STATES) {
    for (const type of INHERITED_KEYS) {
      expect(() => transition(state, { type } as unknown as OrderEvent), `${state} + ${type}`).toThrow(InvalidTransitionError);
    }
  }
});

test('rule 4: an unknown state throws InvalidTransitionError', () => {
  for (const state of ['archived', '', 'toString', 'constructor', '__proto__']) {
    expect(() => transition(state as OrderState, { type: 'pay' }), `"${state}"`).toThrow(InvalidTransitionError);
  }
});

test('rule 5: canTransition matches the table for every combination', () => {
  for (const state of STATES) {
    for (const type of EVENTS) expect(canTransition(state, type), `${state} + ${type}`).toBe(isValid(state, type));
  }
});

test('rule 5: canTransition returns false for unknown input and never throws', () => {
  for (const type of ['explode', ...INHERITED_KEYS]) {
    for (const state of [...STATES, 'archived', 'constructor', '__proto__']) {
      expect(canTransition(state as OrderState, type as OrderEventType), `${state} + ${type}`).toBe(false);
    }
  }
});

test('rule 6: replay returns the final state and the full history', () => {
  const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }]);

  expect(result).toEqual({ state: 'refunded', history: ['pending', 'paid', 'shipped', 'delivered', 'refunded'] });
});

test('rule 6: replay with no events returns the initial state', () => {
  expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  expect(replay([], 'shipped')).toEqual({ state: 'shipped', history: ['shipped'] });
});

test('rule 6: replay starts from a custom initial state', () => {
  expect(replay([{ type: 'deliver' }], 'shipped')).toEqual({ state: 'delivered', history: ['shipped', 'delivered'] });
});

test('rule 7: replay throws on the first invalid event', () => {
  const error = captureError(() => replay([{ type: 'pay' }, { type: 'deliver' }, { type: 'ship' }]));

  expect(error).toBeInstanceOf(InvalidTransitionError);
  expect((error as InvalidTransitionError).state).toBe('paid');
  expect((error as InvalidTransitionError).eventType).toBe('deliver');
});

test('rule 8: replay does not change its input', () => {
  const events: readonly OrderEvent[] = Object.freeze([Object.freeze({ type: 'pay' as const }), Object.freeze({ type: 'ship' as const })]);

  expect(replay(events).state).toBe('shipped');
  expect(events).toEqual([{ type: 'pay' }, { type: 'ship' }]);
});
