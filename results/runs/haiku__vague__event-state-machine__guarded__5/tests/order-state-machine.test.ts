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

const ALLOWED: Array<[OrderState, OrderEventType, OrderState]> = [
  ['pending', 'pay', 'paid'],
  ['paid', 'ship', 'shipped'],
  ['shipped', 'deliver', 'delivered'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'refund', 'refunded'],
  ['delivered', 'refund', 'refunded'],
];

const allowedPairs = new Set(ALLOWED.map(([s, e]) => `${s}:${e}`));

describe('SPEC: normal flow pending → paid → shipped → delivered', () => {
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

describe('SPEC: cancellation and refunds', () => {
  test('a pending order can be cancelled', () => {
    expect(transition('pending', { type: 'cancel' })).toBe('cancelled');
  });
  test('a paid but not shipped order can be refunded', () => {
    expect(transition('paid', { type: 'refund' })).toBe('refunded');
  });
  test('a delivered order can be refunded', () => {
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
  });
  test('a shipped order cannot be refunded', () => {
    expect(() => transition('shipped', { type: 'refund' })).toThrow(InvalidTransitionError);
  });
  test('a pending order cannot be refunded', () => {
    expect(() => transition('pending', { type: 'refund' })).toThrow(InvalidTransitionError);
  });
  test('a paid order cannot be cancelled', () => {
    expect(() => transition('paid', { type: 'cancel' })).toThrow(InvalidTransitionError);
  });
});

describe('SPEC: "Nothing else is allowed"', () => {
  test('every state/event pair not in the allowed list is rejected by canTransition and transition', () => {
    for (const state of ALL_STATES) {
      for (const event of ALL_EVENTS) {
        const allowed = allowedPairs.has(`${state}:${event}`);
        expect(canTransition(state, event), `canTransition(${state}, ${event})`).toBe(allowed);
        if (allowed) {
          expect(() => transition(state, { type: event })).not.toThrow();
        } else {
          expect(() => transition(state, { type: event }), `transition(${state}, ${event})`).toThrow(
            InvalidTransitionError,
          );
        }
      }
    }
  });
  test('cancelled and refunded are terminal', () => {
    for (const event of ALL_EVENTS) {
      expect(canTransition('cancelled', event)).toBe(false);
      expect(canTransition('refunded', event)).toBe(false);
    }
  });
  test('a shipped order cannot be cancelled or paid again', () => {
    expect(canTransition('shipped', 'cancel')).toBe(false);
    expect(canTransition('shipped', 'pay')).toBe(false);
  });
});

describe('SPEC: untrusted events throw InvalidTransitionError', () => {
  test('unknown event type throws', () => {
    expect(() => transition('pending', { type: 'explode' as OrderEventType })).toThrow(InvalidTransitionError);
  });
  test('unknown state throws', () => {
    expect(() => transition('lost' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
  test('inherited property names such as "toString" are not treated as events', () => {
    expect(() => transition('pending', { type: 'toString' as OrderEventType })).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: '__proto__' as OrderEventType })).toThrow(InvalidTransitionError);
    expect(() => transition('constructor' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(canTransition('pending', 'hasOwnProperty' as OrderEventType)).toBe(false);
  });
  test('null, undefined, and non-object events throw', () => {
    expect(() => transition('pending', null as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', undefined as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', 'pay' as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', {} as OrderEvent)).toThrow(InvalidTransitionError);
  });
  test('non-string type values throw', () => {
    expect(() => transition('pending', { type: 42 as unknown as OrderEventType })).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: Symbol('pay') as unknown as OrderEventType })).toThrow(
      InvalidTransitionError,
    );
  });
  test('the thrown error carries state and eventType', () => {
    try {
      transition('shipped', { type: 'cancel' });
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      expect((err as InvalidTransitionError).state).toBe('shipped');
      expect((err as InvalidTransitionError).eventType).toBe('cancel');
      expect((err as Error).name).toBe('InvalidTransitionError');
    }
  });
  test('a Symbol state throws InvalidTransitionError rather than a TypeError', () => {
    expect(() => transition(Symbol('x') as unknown as OrderState, { type: 'pay' })).toThrow(
      InvalidTransitionError,
    );
  });
});

describe('SPEC: canTransition answers yes or no and never throws', () => {
  test('returns true for allowed pairs and false for others', () => {
    expect(canTransition('pending', 'pay')).toBe(true);
    expect(canTransition('pending', 'ship')).toBe(false);
  });
  test('does not throw for malformed input', () => {
    expect(canTransition(undefined as unknown as OrderState, 'pay')).toBe(false);
    expect(canTransition(null as unknown as OrderState, null as unknown as OrderEventType)).toBe(false);
    expect(canTransition(Symbol('x') as unknown as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', Symbol('pay') as unknown as OrderEventType)).toBe(false);
    expect(canTransition('pending', 'toString' as OrderEventType)).toBe(false);
  });
});

describe('SPEC: replay', () => {
  test('starts from pending by default and returns the final state', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result.state).toBe('delivered');
  });
  test('history starts with the initial state and includes every state reached', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }]);
    expect(result.history).toEqual(['pending', 'paid', 'shipped']);
  });
  test('an empty event list returns the initial state with history of just that state', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([], 'paid')).toEqual({ state: 'paid', history: ['paid'] });
  });
  test('accepts a custom initial state', () => {
    expect(replay([{ type: 'ship' }], 'paid')).toEqual({ state: 'shipped', history: ['paid', 'shipped'] });
  });
  test('throws InvalidTransitionError on the first invalid event', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
  });
  test('throws InvalidTransitionError for an invalid event inside the list', () => {
    expect(() => replay([{ type: 'pay' }, null as unknown as OrderEvent])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }, { type: 'bogus' as OrderEventType }])).toThrow(InvalidTransitionError);
  });
  test('throws InvalidTransitionError for a sparse array hole', () => {
    const events = new Array<OrderEvent>(2);
    events[0] = { type: 'pay' };
    expect(() => replay(events)).toThrow(InvalidTransitionError);
  });
  test('throws InvalidTransitionError for an unknown initial state', () => {
    expect(() => replay([], 'lost' as OrderState)).toThrow(InvalidTransitionError);
    expect(() => replay([], 'toString' as OrderState)).toThrow(InvalidTransitionError);
  });
  test('throws InvalidTransitionError when events is not an array', () => {
    expect(() => replay(null as unknown as OrderEvent[])).toThrow(InvalidTransitionError);
    expect(() => replay({ type: 'pay' } as unknown as OrderEvent[])).toThrow(InvalidTransitionError);
  });
  test('does not mutate the input event list', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = JSON.stringify(events);
    replay(events);
    expect(JSON.stringify(events)).toBe(snapshot);
  });
});
