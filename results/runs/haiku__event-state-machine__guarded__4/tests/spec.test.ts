import { describe, expect, test } from 'vitest';
import {
  InvalidTransitionError,
  canTransition,
  replay,
  transition,
  type OrderEvent,
  type OrderEventType,
  type OrderState,
} from '../src/index';

const VALID: Array<[OrderState, OrderEventType, OrderState]> = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];

const STATES: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const EVENTS: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

const isValid = (s: OrderState, e: OrderEventType) =>
  VALID.some(([fs, fe]) => fs === s && fe === e);

// Rule 1: only the table transitions are valid.
describe('Rule 1: only table transitions are valid', () => {
  test('every table transition is accepted by canTransition', () => {
    for (const [s, e] of VALID.map(([s, e]) => [s, e] as const)) {
      expect(canTransition(s, e)).toBe(true);
    }
  });

  test('every other state/event combination is rejected', () => {
    for (const s of STATES) {
      for (const e of EVENTS) {
        if (!isValid(s, e)) {
          expect(canTransition(s, e), `${s} + ${e}`).toBe(false);
        }
      }
    }
  });

  test('a paid order cannot be cancelled', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
    expect(() => transition('paid', { type: 'cancel' })).toThrow(InvalidTransitionError);
  });

  test('cancelled and refunded accept no event', () => {
    for (const e of EVENTS) {
      expect(canTransition('cancelled', e)).toBe(false);
      expect(canTransition('refunded', e)).toBe(false);
    }
  });
});

// Rule 2: transition returns the next state for a valid transition.
describe('Rule 2: transition returns the next state', () => {
  test('returns the table target for every valid transition', () => {
    for (const [s, e, next] of VALID) {
      expect(transition(s, { type: e })).toBe(next);
    }
  });
});

// Rule 3: invalid transition throws InvalidTransitionError with state and eventType.
describe('Rule 3: invalid transition throws with state and eventType', () => {
  test('error carries the current state and the event type', () => {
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

  test('every invalid table combination throws InvalidTransitionError', () => {
    for (const s of STATES) {
      for (const e of EVENTS) {
        if (!isValid(s, e)) {
          expect(() => transition(s, { type: e }), `${s} + ${e}`).toThrow(InvalidTransitionError);
        }
      }
    }
  });
});

// Rule 4: anything outside the table is invalid at runtime, for any string.
describe('Rule 4: unknown states and event types are invalid', () => {
  test('unknown event type throws InvalidTransitionError', () => {
    expect(() => transition('pending', { type: 'explode' as OrderEventType })).toThrow(
      InvalidTransitionError,
    );
  });

  test('unknown state throws InvalidTransitionError', () => {
    expect(() => transition('lost' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  test('inherited Object property names are not treated as valid', () => {
    for (const bad of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      expect(canTransition(bad as OrderState, 'pay')).toBe(false);
      expect(canTransition('pending', bad as OrderEventType)).toBe(false);
      expect(() => transition(bad as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
      expect(() => transition('pending', { type: bad as OrderEventType })).toThrow(
        InvalidTransitionError,
      );
    }
  });

  test('empty string and non-string values are invalid', () => {
    expect(canTransition('' as OrderState, 'pay')).toBe(false);
    expect(() => transition('pending', { type: '' as OrderEventType })).toThrow(
      InvalidTransitionError,
    );
    expect(() => transition('pending', { type: 42 as unknown as OrderEventType })).toThrow(
      InvalidTransitionError,
    );
  });

  test('a missing or null event is invalid, not a TypeError', () => {
    expect(() => transition('pending', undefined as unknown as OrderEvent)).toThrow(
      InvalidTransitionError,
    );
    expect(() => transition('pending', null as unknown as OrderEvent)).toThrow(
      InvalidTransitionError,
    );
  });
});

// Rule 5: canTransition returns booleans and never throws.
describe('Rule 5: canTransition never throws', () => {
  test('returns true for table transitions and false otherwise', () => {
    expect(canTransition('pending', 'pay')).toBe(true);
    expect(canTransition('pending', 'ship')).toBe(false);
  });

  test('does not throw for malformed input', () => {
    const weird: unknown[] = [undefined, null, 1, {}, [], 'nope', '__proto__'];
    for (const v of weird) {
      expect(() => canTransition(v as OrderState, v as OrderEventType)).not.toThrow();
      expect(canTransition(v as OrderState, v as OrderEventType)).toBe(false);
    }
  });
});

// Rule 6: replay applies events in order; default initial 'pending'; history shape.
describe('Rule 6: replay result and history', () => {
  test('default initial state is pending', () => {
    const result = replay([{ type: 'pay' }]);
    expect(result.state).toBe('paid');
    expect(result.history).toEqual(['pending', 'paid']);
  });

  test('history starts with the initial state and has one more entry per event', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  test('no events yields the initial state and a single-entry history', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([], 'paid')).toEqual({ state: 'paid', history: ['paid'] });
  });

  test('custom initial state is used', () => {
    expect(replay([{ type: 'ship' }], 'paid')).toEqual({
      state: 'shipped',
      history: ['paid', 'shipped'],
    });
  });
});

// Rule 7: replay throws on the first invalid event.
describe('Rule 7: replay throws on the first invalid event', () => {
  test('throws InvalidTransitionError with the state where it failed', () => {
    let caught: unknown;
    try {
      replay([{ type: 'pay' }, { type: 'cancel' }, { type: 'ship' }]);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    expect((caught as InvalidTransitionError).state).toBe('paid');
    expect((caught as InvalidTransitionError).eventType).toBe('cancel');
  });

  test('does not process events after the first invalid one', () => {
    const seen: string[] = [];
    const events = new Proxy([{ type: 'ship' }, { type: 'pay' }] as OrderEvent[], {
      get(target, prop, receiver) {
        if (typeof prop === 'string' && /^\d+$/.test(prop)) seen.push(prop);
        return Reflect.get(target, prop, receiver);
      },
    });
    expect(() => replay(events)).toThrow(InvalidTransitionError);
    expect(seen).toEqual(['0']);
  });
});

// Rule 8: replay does not change its input.
describe('Rule 8: replay does not mutate its input', () => {
  test('events array and its objects are unchanged', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = JSON.parse(JSON.stringify(events));
    replay(events);
    expect(events).toEqual(snapshot);
    expect(events).toHaveLength(2);
  });

  test('a successful replay does not alter the history of a later replay', () => {
    const events: OrderEvent[] = [{ type: 'pay' }];
    const first = replay(events);
    first.history.push('cancelled');
    expect(replay(events).history).toEqual(['pending', 'paid']);
  });
});
