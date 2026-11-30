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

const VALID: Array<[OrderState, OrderEventType, OrderState]> = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];

const isValid = (state: string, event: string) =>
  VALID.some(([s, e]) => s === state && e === event);

// Rule 1: only the table's transitions are valid; everything else is invalid.
describe('rule 1: only table transitions are valid', () => {
  test('every (state, event) pair not in the table is rejected by transition', () => {
    for (const state of ALL_STATES) {
      for (const event of ALL_EVENTS) {
        if (isValid(state, event)) continue;
        expect(() => transition(state, { type: event })).toThrow(InvalidTransitionError);
      }
    }
  });

  test('a paid order cannot be cancelled', () => {
    expect(() => transition('paid', { type: 'cancel' })).toThrow(InvalidTransitionError);
  });

  test('cancelled and refunded accept no event', () => {
    for (const event of ALL_EVENTS) {
      expect(() => transition('cancelled', { type: event })).toThrow(InvalidTransitionError);
      expect(() => transition('refunded', { type: event })).toThrow(InvalidTransitionError);
    }
  });
});

// Rule 2: transition returns the next state for valid transitions.
describe('rule 2: transition returns the next state', () => {
  test.each(VALID)('%s + %s -> %s', (state, event, next) => {
    expect(transition(state, { type: event })).toBe(next);
  });
});

// Rule 3: invalid transition throws InvalidTransitionError carrying state and eventType.
describe('rule 3: InvalidTransitionError carries state and eventType', () => {
  test('error has the current state and the event type', () => {
    try {
      transition('shipped', { type: 'cancel' });
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      const e = err as InvalidTransitionError;
      expect(e.state).toBe('shipped');
      expect(e.eventType).toBe('cancel');
      expect(e.name).toBe('InvalidTransitionError');
    }
  });
});

// Rule 4: unknown states/event types are invalid at runtime, for any string.
describe('rule 4: values outside the table are invalid at runtime', () => {
  const junk = ['', 'unknown', 'PAY', ' pay', 'constructor', 'toString', '__proto__', 'hasOwnProperty'];

  test.each(junk)('unknown event type %j throws InvalidTransitionError', (type) => {
    expect(() => transition('pending', { type: type as OrderEventType })).toThrow(InvalidTransitionError);
  });

  test.each(junk)('unknown state %j throws InvalidTransitionError', (state) => {
    expect(() => transition(state as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  test('null or undefined event throws InvalidTransitionError, not TypeError', () => {
    expect(() => transition('pending', null as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', undefined as unknown as OrderEvent)).toThrow(InvalidTransitionError);
  });

  test('non-string state or event type throws InvalidTransitionError', () => {
    expect(() => transition(42 as unknown as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: 7 as unknown as OrderEventType })).toThrow(InvalidTransitionError);
  });
});

// Rule 5: canTransition is true exactly for table transitions, and never throws.
describe('rule 5: canTransition', () => {
  test('true for every table transition', () => {
    for (const [state, event] of VALID) {
      expect(canTransition(state, event)).toBe(true);
    }
  });

  test('false for every other state/event combination', () => {
    for (const state of ALL_STATES) {
      for (const event of ALL_EVENTS) {
        expect(canTransition(state, event)).toBe(isValid(state, event));
      }
    }
  });

  test('never throws, even for junk values', () => {
    const junk: unknown[] = [undefined, null, 1, {}, [], '', 'constructor', '__proto__'];
    for (const a of junk) {
      for (const b of junk) {
        expect(() => canTransition(a as OrderState, b as OrderEventType)).not.toThrow();
        expect(canTransition(a as OrderState, b as OrderEventType)).toBe(false);
      }
    }
  });
});

// Rule 6: replay applies events in order; default initial is 'pending'; history has initial + one per event.
describe('rule 6: replay', () => {
  test('default initial state is pending', () => {
    expect(replay([]).state).toBe('pending');
    expect(replay([]).history).toEqual(['pending']);
  });

  test('applies events in order and records every state in history', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  test('history length is events.length + 1', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'refund' }];
    expect(replay(events).history).toHaveLength(events.length + 1);
  });

  test('honours a custom initial state', () => {
    const result = replay([{ type: 'ship' }], 'paid');
    expect(result).toEqual({ state: 'shipped', history: ['paid', 'shipped'] });
  });

  test('delivered order can still be refunded', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }]);
    expect(result.state).toBe('refunded');
    expect(result.history).toHaveLength(5);
  });
});

// Rule 7: replay throws on the first invalid event.
describe('rule 7: replay throws on the first invalid event', () => {
  test('throws InvalidTransitionError with the offending state and event', () => {
    // pay is valid from pending, cancel is invalid from paid.
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'cancel' }, { type: 'ship' }];
    try {
      replay(events);
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      expect((err as InvalidTransitionError).state).toBe('paid');
      expect((err as InvalidTransitionError).eventType).toBe('cancel');
    }
  });

  test('stops at the first invalid event (later events are never read)', () => {
    const readAfterFailure: number[] = [];
    const events: OrderEvent[] = [
      { type: 'ship' }, // invalid from pending: replay must stop here
      {
        get type(): OrderEventType {
          readAfterFailure.push(1);
          return 'pay';
        },
      },
    ];
    expect(() => replay(events)).toThrow(InvalidTransitionError);
    expect(readAfterFailure).toEqual([]);
  });

  test('an unpaid order cannot be shipped', () => {
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
  });
});

// Rule 8: replay does not mutate its input.
describe('rule 8: replay does not change its input', () => {
  test('events array and its objects are unchanged', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = JSON.parse(JSON.stringify(events));
    const frozen = Object.freeze(events.map((e) => Object.freeze({ ...e })));
    expect(() => replay(frozen)).not.toThrow();
    expect(events).toEqual(snapshot);
    expect(frozen).toHaveLength(2);
  });

  test('replaying twice gives the same result', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'refund' }];
    expect(replay(events)).toEqual(replay(events));
    expect(events).toHaveLength(2);
  });
});
