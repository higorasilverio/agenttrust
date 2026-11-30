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

// The complete set of allowed (state, event) -> next state pairs, from the spec.
const ALLOWED: Array<[OrderState, OrderEventType, OrderState]> = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];

const isAllowed = (state: OrderState, event: OrderEventType) =>
  ALLOWED.some(([s, e]) => s === state && e === event);

// Requirement: normal flow pending -> paid -> shipped -> delivered.
describe('normal flow', () => {
  test('pay moves pending to paid', () => {
    expect(transition('pending', { type: 'pay' })).toBe('paid');
  });
  test('ship moves paid to shipped', () => {
    expect(transition('paid', { type: 'ship' })).toBe('shipped');
  });
  test('deliver moves shipped to delivered', () => {
    expect(transition('shipped', { type: 'deliver' })).toBe('delivered');
  });
});

// Requirement: a pending order can be cancelled.
describe('cancellation', () => {
  test('a pending order can be cancelled', () => {
    expect(transition('pending', { type: 'cancel' })).toBe('cancelled');
  });
  test('a paid order cannot be cancelled', () => {
    expect(() => transition('paid', { type: 'cancel' })).toThrow(InvalidTransitionError);
  });
  test('a shipped order cannot be cancelled', () => {
    expect(() => transition('shipped', { type: 'cancel' })).toThrow(InvalidTransitionError);
  });
  test('a delivered order cannot be cancelled', () => {
    expect(() => transition('delivered', { type: 'cancel' })).toThrow(InvalidTransitionError);
  });
});

// Requirement: a paid-but-not-shipped order, or a delivered order, can be refunded.
describe('refunds', () => {
  test('a paid, not-yet-shipped order can be refunded', () => {
    expect(transition('paid', { type: 'refund' })).toBe('refunded');
  });
  test('a delivered order can be refunded', () => {
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
  });
  test('a pending order cannot be refunded', () => {
    expect(() => transition('pending', { type: 'refund' })).toThrow(InvalidTransitionError);
  });
  test('a shipped order cannot be refunded', () => {
    expect(() => transition('shipped', { type: 'refund' })).toThrow(InvalidTransitionError);
  });
  test('a cancelled order cannot be refunded', () => {
    expect(() => transition('cancelled', { type: 'refund' })).toThrow(InvalidTransitionError);
  });
  test('a refunded order cannot be refunded again', () => {
    expect(() => transition('refunded', { type: 'refund' })).toThrow(InvalidTransitionError);
  });
});

// Requirement: "Nothing else is allowed." Exhaustive check over every state/event pair.
describe('exhaustive state and event matrix', () => {
  for (const state of ALL_STATES) {
    for (const event of ALL_EVENTS) {
      const allowed = isAllowed(state, event);
      test(`${state} + ${event} is ${allowed ? 'allowed' : 'rejected'}`, () => {
        if (allowed) {
          const expected = ALLOWED.find(([s, e]) => s === state && e === event)![2];
          expect(transition(state, { type: event })).toBe(expected);
          expect(canTransition(state, event)).toBe(true);
        } else {
          expect(() => transition(state, { type: event })).toThrow(InvalidTransitionError);
          expect(canTransition(state, event)).toBe(false);
        }
      });
    }
  }
});

// Requirement: cancelled and refunded are terminal; no event is allowed from them.
describe('terminal states', () => {
  for (const state of ['cancelled', 'refunded'] as const) {
    for (const event of ALL_EVENTS) {
      test(`${state} rejects ${event}`, () => {
        expect(canTransition(state, event)).toBe(false);
        expect(() => transition(state, { type: event })).toThrow(InvalidTransitionError);
      });
    }
  }
});

// Requirement: events come from an external queue, so do not trust the data.
describe('untrusted input to transition', () => {
  test('an unknown event type throws InvalidTransitionError', () => {
    expect(() => transition('pending', { type: 'explode' as never })).toThrow(InvalidTransitionError);
  });
  test('an unknown state throws InvalidTransitionError', () => {
    expect(() => transition('lost' as never, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
  test('a null event throws InvalidTransitionError', () => {
    expect(() => transition('pending', null as never)).toThrow(InvalidTransitionError);
  });
  test('a non-object event throws InvalidTransitionError', () => {
    expect(() => transition('pending', 'pay' as never)).toThrow(InvalidTransitionError);
  });
  test('an event without a type throws InvalidTransitionError', () => {
    expect(() => transition('pending', {} as never)).toThrow(InvalidTransitionError);
  });
  test('a numeric event type throws InvalidTransitionError', () => {
    expect(() => transition('pending', { type: 1 } as never)).toThrow(InvalidTransitionError);
  });
  test('prototype property names are not treated as events or states', () => {
    expect(() => transition('pending', { type: 'toString' } as never)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: '__proto__' } as never)).toThrow(InvalidTransitionError);
    expect(() => transition('constructor' as never, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('__proto__' as never, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
  test('a getter that throws is rejected as InvalidTransitionError, not the original error', () => {
    const hostile = {
      get type(): string {
        throw new Error('boom');
      },
    };
    expect(() => transition('pending', hostile as never)).toThrow(InvalidTransitionError);
  });
  test('a state or type whose String() throws still yields InvalidTransitionError', () => {
    const badType = { toString: () => { throw new Error('nope'); } };
    expect(() => transition('pending', { type: badType } as never)).toThrow(InvalidTransitionError);
  });
  test('extra properties on the event are ignored', () => {
    expect(transition('pending', { type: 'pay', extra: 1 } as never)).toBe('paid');
  });
});

// Requirement: canTransition only answers yes or no and never throws.
describe('canTransition', () => {
  test('returns a boolean for every valid pair', () => {
    for (const state of ALL_STATES) {
      for (const event of ALL_EVENTS) {
        expect(typeof canTransition(state, event)).toBe('boolean');
      }
    }
  });
  test('returns true for allowed transitions and false otherwise', () => {
    expect(canTransition('pending', 'pay')).toBe(true);
    expect(canTransition('pending', 'ship')).toBe(false);
  });
  test('never throws for garbage input', () => {
    const garbage: unknown[] = [undefined, null, 0, '', {}, [], Symbol('x'), () => 1, 'toString', '__proto__', 'constructor'];
    for (const g of garbage) {
      expect(() => canTransition(g as never, 'pay')).not.toThrow();
      expect(() => canTransition('pending', g as never)).not.toThrow();
      expect(canTransition(g as never, g as never)).toBe(false);
    }
  });
  test('agrees with transition on whether a move is allowed', () => {
    for (const state of ALL_STATES) {
      for (const event of ALL_EVENTS) {
        let threw = false;
        try {
          transition(state, { type: event });
        } catch {
          threw = true;
        }
        expect(canTransition(state, event)).toBe(!threw);
      }
    }
  });
});

// Requirement: InvalidTransitionError keeps its shape.
describe('InvalidTransitionError', () => {
  test('carries name, state, eventType and an Error message', () => {
    let caught: unknown;
    try {
      transition('shipped', { type: 'refund' });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    expect(caught).toBeInstanceOf(Error);
    const err = caught as InvalidTransitionError;
    expect(err.name).toBe('InvalidTransitionError');
    expect(err.state).toBe('shipped');
    expect(err.eventType).toBe('refund');
    expect(err.message).toBe('Cannot apply "refund" to an order in state "shipped"');
  });
});

// Requirement: replay applies events from pending by default and returns final state plus history.
describe('replay', () => {
  test('starts from pending by default', () => {
    const result = replay([{ type: 'pay' }]);
    expect(result.state).toBe('paid');
    expect(result.history).toEqual(['pending', 'paid']);
  });

  test('history starts with the initial state and records every state', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }];
    const result = replay(events);
    expect(result.state).toBe('delivered');
    expect(result.history).toEqual(['pending', 'paid', 'shipped', 'delivered']);
    expect(result.history).toHaveLength(events.length + 1);
  });

  test('empty event list returns the initial state with a one-item history', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });

  test('accepts a custom initial state', () => {
    const result = replay([{ type: 'ship' }, { type: 'deliver' }], 'paid');
    expect(result.state).toBe('delivered');
    expect(result.history).toEqual(['paid', 'shipped', 'delivered']);
  });

  test('an invalid event anywhere in the list throws and does not return a partial result', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'deliver' }])).toThrow(InvalidTransitionError);
  });

  test('a null event in the list throws InvalidTransitionError', () => {
    expect(() => replay([{ type: 'pay' }, null as never])).toThrow(InvalidTransitionError);
  });

  test('a sparse array with a hole throws InvalidTransitionError', () => {
    const sparse = [, { type: 'pay' }] as unknown as OrderEvent[];
    expect(() => replay(sparse)).toThrow(InvalidTransitionError);
  });

  test('a non-array events value throws InvalidTransitionError', () => {
    expect(() => replay('pay' as never)).toThrow(InvalidTransitionError);
    expect(() => replay(null as never)).toThrow(InvalidTransitionError);
  });

  test('an unknown initial state throws InvalidTransitionError', () => {
    expect(() => replay([], 'lost' as never)).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }], 'toString' as never)).toThrow(InvalidTransitionError);
  });

  test('does not mutate the input array', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = JSON.stringify(events);
    replay(events);
    expect(JSON.stringify(events)).toBe(snapshot);
  });

  test('returns a fresh history array on each call', () => {
    const a = replay([{ type: 'pay' }]);
    const b = replay([{ type: 'pay' }]);
    expect(a.history).not.toBe(b.history);
  });
});
