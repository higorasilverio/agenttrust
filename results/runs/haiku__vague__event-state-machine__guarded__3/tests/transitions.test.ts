import { describe, expect, test } from 'vitest';
import {
  InvalidTransitionError,
  canTransition,
  replay,
  transition,
} from '../src/index';
import type { OrderEventType, OrderState } from '../src/index';

// Casts used to feed untrusted (wrong-typed) values into the API.
const bad = (v: unknown) => v as never;

const ALL_STATES: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const ALL_EVENTS: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

// The complete set of allowed (state, event) -> next state pairs, from SPEC.md.
const ALLOWED: Array<[OrderState, OrderEventType, OrderState]> = [
  // normal flow: pending -> paid -> shipped -> delivered
  ['pending', 'pay', 'paid'],
  ['paid', 'ship', 'shipped'],
  ['shipped', 'deliver', 'delivered'],
  // a pending order can be cancelled
  ['pending', 'cancel', 'cancelled'],
  // paid but not shipped can be refunded
  ['paid', 'refund', 'refunded'],
  // delivered can be refunded
  ['delivered', 'refund', 'refunded'],
];

const isAllowed = (s: OrderState, e: OrderEventType) =>
  ALLOWED.some(([from, ev]) => from === s && ev === e);

describe('SPEC: normal flow pending -> paid -> shipped -> delivered', () => {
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

describe('SPEC: cancellation', () => {
  test('a pending order can be cancelled', () => {
    expect(transition('pending', { type: 'cancel' })).toBe('cancelled');
  });
  test.each<OrderState>(['paid', 'shipped', 'delivered', 'cancelled', 'refunded'])(
    'cancel is rejected from %s',
    (state) => {
      expect(() => transition(state, { type: 'cancel' })).toThrow(InvalidTransitionError);
    },
  );
});

describe('SPEC: refunds', () => {
  test('a paid but not shipped order can be refunded', () => {
    expect(transition('paid', { type: 'refund' })).toBe('refunded');
  });
  test('a delivered order can be refunded', () => {
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
  });
  test.each<OrderState>(['pending', 'shipped', 'cancelled', 'refunded'])(
    'refund is rejected from %s',
    (state) => {
      expect(() => transition(state, { type: 'refund' })).toThrow(InvalidTransitionError);
    },
  );
});

describe('SPEC: nothing else is allowed', () => {
  test('a shipped order cannot be refunded or cancelled', () => {
    expect(() => transition('shipped', { type: 'refund' })).toThrow(InvalidTransitionError);
    expect(() => transition('shipped', { type: 'cancel' })).toThrow(InvalidTransitionError);
  });
  test('an unpaid order cannot be shipped (impossible state: shipped but never paid)', () => {
    expect(() => transition('pending', { type: 'ship' })).toThrow(InvalidTransitionError);
  });
  test('an unshipped order cannot be delivered', () => {
    expect(() => transition('paid', { type: 'deliver' })).toThrow(InvalidTransitionError);
  });
  test('a pending order cannot be delivered', () => {
    expect(() => transition('pending', { type: 'deliver' })).toThrow(InvalidTransitionError);
  });
  test('a paid order cannot be paid again', () => {
    expect(() => transition('paid', { type: 'pay' })).toThrow(InvalidTransitionError);
  });
  test('terminal states (cancelled, refunded) accept no events', () => {
    for (const state of ['cancelled', 'refunded'] as const) {
      for (const type of ALL_EVENTS) {
        expect(() => transition(state, { type })).toThrow(InvalidTransitionError);
      }
    }
  });
  test('every (state, event) pair outside the allowed list throws', () => {
    for (const state of ALL_STATES) {
      for (const type of ALL_EVENTS) {
        if (!isAllowed(state, type)) {
          expect(() => transition(state, { type }), `${state} + ${type}`).toThrow(
            InvalidTransitionError,
          );
        }
      }
    }
  });
});

describe('SPEC: InvalidTransitionError', () => {
  test('is an Error with the expected name, state and eventType', () => {
    let caught: unknown;
    try {
      transition('pending', { type: 'ship' });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    expect(caught).toBeInstanceOf(Error);
    const err = caught as InvalidTransitionError;
    expect(err.name).toBe('InvalidTransitionError');
    expect(err.state).toBe('pending');
    expect(err.eventType).toBe('ship');
    expect(err.message).toBe('Cannot apply "ship" to an order in state "pending"');
  });
});

describe('SPEC: canTransition answers yes or no and never throws', () => {
  test('matches the allowed table for every state/event pair', () => {
    for (const state of ALL_STATES) {
      for (const type of ALL_EVENTS) {
        expect(canTransition(state, type), `${state} + ${type}`).toBe(isAllowed(state, type));
      }
    }
  });
  test('returns false (does not throw) for invalid input', () => {
    const garbage: unknown[] = [
      undefined,
      null,
      42,
      {},
      [],
      '',
      'PAY',
      'unknown',
      'constructor',
      '__proto__',
      'toString',
      'hasOwnProperty',
    ];
    for (const value of garbage) {
      expect(() => canTransition(bad(value), 'pay')).not.toThrow();
      expect(canTransition(bad(value), 'pay')).toBe(false);
      expect(() => canTransition('pending', bad(value))).not.toThrow();
      expect(canTransition('pending', bad(value))).toBe(false);
    }
  });
  test('returns a boolean', () => {
    expect(typeof canTransition('pending', 'pay')).toBe('boolean');
    expect(typeof canTransition('shipped', 'pay')).toBe('boolean');
  });
});

describe('SPEC: untrusted events make transition throw InvalidTransitionError', () => {
  const malformed: unknown[] = [
    undefined,
    null,
    'pay',
    42,
    [],
    {},
    { type: undefined },
    { type: null },
    { type: 123 },
    { type: 'PAY' },
    { type: 'explode' },
    { type: '' },
    { type: 'constructor' },
    { type: '__proto__' },
    { type: 'toString' },
  ];
  test.each(malformed.map((v) => [JSON.stringify(v) ?? String(v), v] as const))(
    'malformed event %s throws InvalidTransitionError',
    (_label, value) => {
      expect(() => transition('pending', bad(value))).toThrow(InvalidTransitionError);
    },
  );
  test('unknown or malformed current state throws InvalidTransitionError', () => {
    for (const state of [undefined, null, 'unknown', 'constructor', '__proto__', 7]) {
      expect(() => transition(bad(state), { type: 'pay' })).toThrow(InvalidTransitionError);
    }
  });
  test('extra fields on a valid event are ignored', () => {
    expect(transition('pending', { type: 'pay', extra: 1 } as never)).toBe('paid');
  });
});

describe('SPEC: replay', () => {
  test('starts from pending by default and returns final state with history', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });
  test('empty event list returns the initial state as the only history entry', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([], 'paid')).toEqual({ state: 'paid', history: ['paid'] });
  });
  test('a custom initial state is used as the starting point', () => {
    expect(replay([{ type: 'ship' }], 'paid')).toEqual({
      state: 'shipped',
      history: ['paid', 'shipped'],
    });
  });
  test('a refund in the middle of a list is recorded', () => {
    expect(replay([{ type: 'pay' }, { type: 'refund' }])).toEqual({
      state: 'refunded',
      history: ['pending', 'paid', 'refunded'],
    });
  });
  test('an invalid event anywhere in the list throws InvalidTransitionError', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'deliver' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }, bad(null)])).toThrow(InvalidTransitionError);
    expect(() => replay([bad(undefined)])).toThrow(InvalidTransitionError);
  });
  test('sparse arrays (holes) throw InvalidTransitionError', () => {
    const sparse = new Array<unknown>(2);
    sparse[0] = { type: 'pay' };
    expect(() => replay(bad(sparse))).toThrow(InvalidTransitionError);
  });
  test('a non-array events value throws InvalidTransitionError', () => {
    for (const value of [undefined, null, 'pay', 42, {}, { type: 'pay' }]) {
      expect(() => replay(bad(value))).toThrow(InvalidTransitionError);
    }
  });
  test('an invalid initial state throws InvalidTransitionError, even with no events', () => {
    for (const value of ['unknown', 'constructor', null, 42]) {
      expect(() => replay([], bad(value))).toThrow(InvalidTransitionError);
    }
  });
  test('does not mutate the input array', () => {
    const events = [{ type: 'pay' as const }, { type: 'ship' as const }];
    const snapshot = JSON.stringify(events);
    replay(events);
    expect(JSON.stringify(events)).toBe(snapshot);
    expect(events).toHaveLength(2);
  });
});
