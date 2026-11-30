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

const TABLE: Array<[OrderState, OrderEventType, OrderState]> = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];

const STATES: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const EVENTS: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

// Rule 1: only table transitions are valid; every other combination is invalid.
describe('Rule 1: only table transitions are valid', () => {
  test('every table entry is accepted by canTransition and transition', () => {
    for (const [from, event, to] of TABLE) {
      expect(canTransition(from, event)).toBe(true);
      expect(transition(from, { type: event })).toBe(to);
    }
  });

  test('every other state/event combination is rejected', () => {
    for (const state of STATES) {
      for (const event of EVENTS) {
        const inTable = TABLE.some(([f, e]) => f === state && e === event);
        if (inTable) continue;
        expect(canTransition(state, event)).toBe(false);
        expect(() => transition(state, { type: event })).toThrow(InvalidTransitionError);
      }
    }
  });

  test('a paid order cannot be cancelled', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
    expect(() => transition('paid', { type: 'cancel' })).toThrow(InvalidTransitionError);
  });

  test('cancelled and refunded accept no event', () => {
    for (const event of EVENTS) {
      expect(canTransition('cancelled', event)).toBe(false);
      expect(canTransition('refunded', event)).toBe(false);
      expect(() => transition('cancelled', { type: event })).toThrow(InvalidTransitionError);
      expect(() => transition('refunded', { type: event })).toThrow(InvalidTransitionError);
    }
  });
});

// Rule 2: transition returns the next state for a valid transition.
describe('Rule 2: transition returns the next state', () => {
  test('returns the next state for a valid event', () => {
    expect(transition('pending', { type: 'pay' })).toBe('paid');
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
  });
});

// Rule 3: invalid transition throws InvalidTransitionError with state and eventType.
describe('Rule 3: invalid transition throws with state and eventType', () => {
  test('error carries the current state and event type', () => {
    let caught: unknown;
    try {
      transition('shipped', { type: 'cancel' });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    const err = caught as InvalidTransitionError;
    expect(err.state).toBe('shipped');
    expect(err.eventType).toBe('cancel');
    expect(err.name).toBe('InvalidTransitionError');
  });
});

// Rule 4: unknown event types or states at runtime are invalid for any string.
describe('Rule 4: unknown runtime values are invalid', () => {
  const hostile = ['', 'unknown', 'PAY', ' pay', 'constructor', 'toString', '__proto__', 'hasOwnProperty'];

  test('unknown event types throw InvalidTransitionError', () => {
    for (const bad of hostile) {
      expect(() => transition('pending', { type: bad as OrderEventType })).toThrow(InvalidTransitionError);
    }
  });

  test('unknown states throw InvalidTransitionError', () => {
    for (const bad of hostile) {
      expect(() => transition(bad as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
    }
  });

  test('canTransition returns false for unknown values', () => {
    for (const bad of hostile) {
      expect(canTransition('pending', bad as OrderEventType)).toBe(false);
      expect(canTransition(bad as OrderState, 'pay')).toBe(false);
    }
  });

  test('a prototype key as event type does not produce a state', () => {
    expect(() => transition('pending', { type: 'constructor' as OrderEventType })).toThrow(InvalidTransitionError);
  });
});

// Rule 5: canTransition returns booleans and never throws.
describe('Rule 5: canTransition is boolean and never throws', () => {
  test('returns true for table entries and false otherwise', () => {
    expect(canTransition('pending', 'pay')).toBe(true);
    expect(canTransition('pending', 'ship')).toBe(false);
  });

  test('never throws, even for null, undefined or non-string input', () => {
    expect(() => canTransition(null as unknown as OrderState, 'pay')).not.toThrow();
    expect(() => canTransition('pending', undefined as unknown as OrderEventType)).not.toThrow();
    expect(() => canTransition(42 as unknown as OrderState, {} as unknown as OrderEventType)).not.toThrow();
    expect(canTransition(null as unknown as OrderState, 'pay')).toBe(false);
  });
});

// Rule 6: replay applies events in order, default initial 'pending', returns { state, history }.
describe('Rule 6: replay applies events and records history', () => {
  test('default initial state is pending', () => {
    const result = replay([{ type: 'pay' }]);
    expect(result.state).toBe('paid');
    expect(result.history).toEqual(['pending', 'paid']);
  });

  test('history starts with the initial state and has one more entry per event', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }];
    const result = replay(events);
    expect(result.history).toEqual(['pending', 'paid', 'shipped', 'delivered']);
    expect(result.history).toHaveLength(events.length + 1);
    expect(result.state).toBe('delivered');
  });

  test('explicit initial state is used', () => {
    const result = replay([{ type: 'ship' }], 'paid');
    expect(result.state).toBe('shipped');
    expect(result.history).toEqual(['paid', 'shipped']);
  });

  test('empty events return the initial state with a one-entry history', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
});

// Rule 7: replay throws on the first invalid event.
describe('Rule 7: replay throws on the first invalid event', () => {
  test('throws InvalidTransitionError with the state at the failing step', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'cancel' }, { type: 'ship' }];
    expect(() => replay(events)).toThrow(InvalidTransitionError);
    try {
      replay(events);
    } catch (err) {
      expect((err as InvalidTransitionError).state).toBe('paid');
      expect((err as InvalidTransitionError).eventType).toBe('cancel');
    }
  });

  test('stops at the first invalid event and does not process later ones', () => {
    const seen: string[] = [];
    const events = [{ type: 'ship' }, { type: 'pay' }].map((e) => {
      seen.push(e.type);
      return e as OrderEvent;
    });
    expect(() => replay(events)).toThrow(InvalidTransitionError);
    expect(seen).toEqual(['ship', 'pay']);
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

  test('the returned history is a new array, not the initial reference', () => {
    const result = replay([]);
    result.history.push('paid');
    expect(replay([]).history).toEqual(['pending']);
  });
});
