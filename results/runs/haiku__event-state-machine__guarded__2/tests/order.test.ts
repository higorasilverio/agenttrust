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

const ALL_STATES: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const ALL_EVENTS: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

const TABLE: Array<[OrderState, OrderEventType, OrderState]> = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];

const validPairs = new Set(TABLE.map(([s, e]) => `${s}|${e}`));

// Rule 1: only the transitions in the table are valid.
describe('Rule 1: only table transitions are valid', () => {
  test('every pair not in the table is invalid (exhaustive over known states and events)', () => {
    for (const state of ALL_STATES) {
      for (const event of ALL_EVENTS) {
        if (validPairs.has(`${state}|${event}`)) continue;
        expect(canTransition(state, event), `${state} + ${event}`).toBe(false);
        expect(() => transition(state, { type: event })).toThrow(InvalidTransitionError);
      }
    }
  });

  test('a paid order cannot be cancelled', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
    expect(() => transition('paid', { type: 'cancel' })).toThrow(InvalidTransitionError);
  });

  test('cancelled accepts no event', () => {
    for (const event of ALL_EVENTS) {
      expect(canTransition('cancelled', event)).toBe(false);
      expect(() => transition('cancelled', { type: event })).toThrow(InvalidTransitionError);
    }
  });

  test('refunded accepts no event', () => {
    for (const event of ALL_EVENTS) {
      expect(canTransition('refunded', event)).toBe(false);
      expect(() => transition('refunded', { type: event })).toThrow(InvalidTransitionError);
    }
  });
});

// Rule 2: transition returns the next state for a valid transition.
describe('Rule 2: transition returns the next state', () => {
  test.each(TABLE)('transition(%s, %s) returns %s', (state, event, next) => {
    expect(transition(state, { type: event })).toBe(next);
  });
});

// Rule 3: invalid transition throws InvalidTransitionError with state and eventType.
describe('Rule 3: invalid transition throws with state and eventType', () => {
  test('error carries the current state and the event type', () => {
    let caught: unknown;
    try {
      transition('shipped', { type: 'cancel' });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    const e = caught as InvalidTransitionError;
    expect(e.state).toBe('shipped');
    expect(e.eventType).toBe('cancel');
    expect(e.name).toBe('InvalidTransitionError');
  });
});

// Rule 4: any event type or state not in the table is invalid at runtime.
describe('Rule 4: unknown runtime values are invalid', () => {
  test('unknown event type string throws InvalidTransitionError', () => {
    expect(() => transition('pending', { type: 'explode' } as unknown as OrderEvent)).toThrow(
      InvalidTransitionError,
    );
  });

  test('unknown state string throws InvalidTransitionError', () => {
    expect(() => transition('lost' as unknown as OrderState, { type: 'pay' })).toThrow(
      InvalidTransitionError,
    );
  });

  test('prototype property names are not treated as transitions', () => {
    for (const name of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      expect(canTransition('pending', name as unknown as OrderEventType)).toBe(false);
      expect(() => transition('pending', { type: name as unknown as OrderEventType })).toThrow(
        InvalidTransitionError,
      );
      expect(canTransition(name as unknown as OrderState, 'pay')).toBe(false);
    }
  });

  test('missing or null event throws InvalidTransitionError, not a TypeError', () => {
    expect(() => transition('pending', undefined as unknown as OrderEvent)).toThrow(
      InvalidTransitionError,
    );
    expect(() => transition('pending', null as unknown as OrderEvent)).toThrow(
      InvalidTransitionError,
    );
  });
});

// Rule 5: canTransition returns true for table entries, false otherwise, never throws.
describe('Rule 5: canTransition', () => {
  test.each(TABLE)('canTransition(%s, %s) is true', (state, event) => {
    expect(canTransition(state, event)).toBe(true);
  });

  test('never throws for unknown runtime values', () => {
    expect(() => canTransition('nope' as unknown as OrderState, 'pay')).not.toThrow();
    expect(canTransition('nope' as unknown as OrderState, 'pay')).toBe(false);
    expect(() => canTransition('pending', 42 as unknown as OrderEventType)).not.toThrow();
    expect(canTransition('pending', 42 as unknown as OrderEventType)).toBe(false);
    expect(() => canTransition(undefined as unknown as OrderState, undefined as unknown as OrderEventType)).not.toThrow();
    expect(canTransition(undefined as unknown as OrderState, undefined as unknown as OrderEventType)).toBe(false);
  });
});

// Rule 6: replay applies events in order; default initial is 'pending'; history has one entry per event plus initial.
describe('Rule 6: replay', () => {
  test('default initial state is pending', () => {
    const result = replay([{ type: 'pay' }]);
    expect(result.state).toBe('paid');
    expect(result.history).toEqual(['pending', 'paid']);
  });

  test('history starts with initial and has one more entry per event, in order', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
    expect(result.history).toHaveLength(4);
  });

  test('empty events returns initial state with history of just the initial', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([], 'paid')).toEqual({ state: 'paid', history: ['paid'] });
  });

  test('explicit initial state is used', () => {
    const result = replay([{ type: 'ship' }], 'paid');
    expect(result).toEqual({ state: 'shipped', history: ['paid', 'shipped'] });
  });
});

// Rule 7: replay throws on the first invalid event.
describe('Rule 7: replay throws on first invalid event', () => {
  test('throws InvalidTransitionError with the state at the failing event', () => {
    const events: OrderEvent[] = [{ type: 'ship' }, { type: 'pay' }];
    expect(() => replay(events)).toThrow(InvalidTransitionError);
    try {
      replay(events);
    } catch (err) {
      const e = err as InvalidTransitionError;
      expect(e.state).toBe('pending');
      expect(e.eventType).toBe('ship');
    }
  });

  test('stops at the first invalid event and does not process later events', () => {
    const seen: string[] = [];
    const events = [
      { type: 'pay' },
      { type: 'cancel' },
      { type: 'refund' },
    ] as OrderEvent[];
    const proxied = new Proxy(events, {
      get(target, prop, receiver) {
        if (typeof prop === 'string' && /^\d+$/.test(prop)) seen.push(prop);
        return Reflect.get(target, prop, receiver);
      },
    });
    expect(() => replay(proxied)).toThrow(InvalidTransitionError);
    expect(seen).toEqual(['0', '1']);
  });
});

// Rule 8: replay does not change its input.
describe('Rule 8: replay does not mutate input', () => {
  test('events array and its objects are unchanged', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = JSON.parse(JSON.stringify(events));
    const lengthBefore = events.length;
    replay(events);
    expect(events).toEqual(snapshot);
    expect(events.length).toBe(lengthBefore);
  });

  test('input is unchanged even when replay throws', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'pay' }];
    const snapshot = JSON.parse(JSON.stringify(events));
    expect(() => replay(events)).toThrow(InvalidTransitionError);
    expect(events).toEqual(snapshot);
  });
});
