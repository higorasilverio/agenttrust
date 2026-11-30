import { describe, expect, it } from 'vitest';
import {
  InvalidTransitionError,
  canTransition,
  replay,
  transition,
  type OrderEvent,
  type OrderEventType,
  type OrderState,
} from '../src/index';

const ALL_STATES: OrderState[] = [
  'pending',
  'paid',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
];
const ALL_EVENTS: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

// The only allowed transitions, as [from, event, to].
const ALLOWED: ReadonlyArray<[OrderState, OrderEventType, OrderState]> = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];

const ev = (type: OrderEventType): OrderEvent => ({ type });

// Untrusted input, as it could arrive from an external queue.
const GARBAGE: unknown[] = [
  undefined,
  null,
  0,
  42,
  '',
  'pay',
  true,
  [],
  {},
  { type: 42 },
  { type: null },
  { type: undefined },
  { type: 'teleport' },
  { type: 'PAY' },
  { type: 'constructor' },
  { type: 'toString' },
  { type: '__proto__' },
  { type: 'hasOwnProperty' },
];

const GARBAGE_STATES: unknown[] = [
  undefined,
  null,
  0,
  '',
  'lost',
  'PENDING',
  'constructor',
  'toString',
  '__proto__',
  'hasOwnProperty',
];

describe('order state machine: allowed transitions', () => {
  it('follows the normal flow pending -> paid -> shipped -> delivered', () => {
    expect(transition('pending', ev('pay'))).toBe('paid');
    expect(transition('paid', ev('ship'))).toBe('shipped');
    expect(transition('shipped', ev('deliver'))).toBe('delivered');
  });

  it('allows cancelling only a pending order', () => {
    expect(transition('pending', ev('cancel'))).toBe('cancelled');
  });

  it('allows refunding a paid-but-not-shipped order and a delivered order', () => {
    expect(transition('paid', ev('refund'))).toBe('refunded');
    expect(transition('delivered', ev('refund'))).toBe('refunded');
  });

  it('replays the normal flow and records the history', () => {
    expect(replay([ev('pay'), ev('ship'), ev('deliver')])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });
});

describe('order state machine: everything else is forbidden', () => {
  it('rejects the spec example: shipped but never paid', () => {
    expect(canTransition('pending', 'ship')).toBe(false);
    expect(() => transition('pending', ev('ship'))).toThrow(InvalidTransitionError);
  });

  it('canTransition matches the allowed table for every state and event pair', () => {
    for (const state of ALL_STATES) {
      for (const eventType of ALL_EVENTS) {
        const expected = ALLOWED.some(([from, e]) => from === state && e === eventType);
        expect(canTransition(state, eventType), `${state} + ${eventType}`).toBe(expected);
      }
    }
  });

  it('transition throws for every forbidden state and event pair', () => {
    for (const state of ALL_STATES) {
      for (const eventType of ALL_EVENTS) {
        const allowed = ALLOWED.some(([from, e]) => from === state && e === eventType);
        if (allowed) continue;
        expect(
          () => transition(state, ev(eventType)),
          `${state} + ${eventType}`,
        ).toThrow(InvalidTransitionError);
      }
    }
  });

  it('cancelled and refunded are terminal', () => {
    for (const terminal of ['cancelled', 'refunded'] as const) {
      for (const eventType of ALL_EVENTS) {
        expect(canTransition(terminal, eventType)).toBe(false);
      }
    }
  });
});

describe('canTransition', () => {
  it('returns a boolean and never throws, even for untrusted input', () => {
    for (const state of [...ALL_STATES, ...GARBAGE_STATES] as OrderState[]) {
      for (const eventType of [...ALL_EVENTS, ...GARBAGE] as OrderEventType[]) {
        expect(() => canTransition(state, eventType)).not.toThrow();
        expect(typeof canTransition(state, eventType)).toBe('boolean');
      }
    }
  });

  it('returns false for prototype property names instead of inherited values', () => {
    expect(canTransition('pending', 'constructor' as OrderEventType)).toBe(false);
    expect(canTransition('constructor' as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', '__proto__' as OrderEventType)).toBe(false);
  });
});

describe('transition with untrusted input', () => {
  it('throws InvalidTransitionError for a malformed event', () => {
    for (const bad of GARBAGE) {
      expect(
        () => transition('pending', bad as OrderEvent),
        `event ${JSON.stringify(bad)}`,
      ).toThrow(InvalidTransitionError);
    }
  });

  it('throws InvalidTransitionError for an unknown state', () => {
    for (const bad of GARBAGE_STATES) {
      expect(
        () => transition(bad as OrderState, ev('pay')),
        `state ${String(bad)}`,
      ).toThrow(InvalidTransitionError);
    }
  });

  it('does not throw a TypeError or other error type for weird input', () => {
    expect(() => transition(Object.create(null) as OrderState, Object.create(null))).toThrow(
      InvalidTransitionError,
    );
  });
});

describe('InvalidTransitionError', () => {
  it('is an Error with the documented name, message, state and eventType', () => {
    let caught: unknown;
    try {
      transition('shipped', ev('cancel'));
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    expect(caught).toBeInstanceOf(Error);
    const err = caught as InvalidTransitionError;
    expect(err.name).toBe('InvalidTransitionError');
    expect(err.state).toBe('shipped');
    expect(err.eventType).toBe('cancel');
    expect(err.message).toBe('Cannot apply "cancel" to an order in state "shipped"');
  });
});

describe('replay', () => {
  it('starts from pending by default', () => {
    expect(replay([ev('pay')])).toEqual({ state: 'paid', history: ['pending', 'paid'] });
  });

  it('returns the initial state as the only history entry for an empty event list', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([], 'paid')).toEqual({ state: 'paid', history: ['paid'] });
  });

  it('starts from a custom initial state when given one', () => {
    expect(replay([ev('ship'), ev('deliver')], 'paid')).toEqual({
      state: 'delivered',
      history: ['paid', 'shipped', 'delivered'],
    });
  });

  it('throws InvalidTransitionError when a middle event is invalid', () => {
    expect(() => replay([ev('pay'), ev('pay'), ev('ship')])).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for a malformed event in the list', () => {
    expect(() => replay([ev('pay'), null as unknown as OrderEvent])).toThrow(
      InvalidTransitionError,
    );
  });

  it('throws InvalidTransitionError for an invalid initial state', () => {
    expect(() => replay([], 'lost' as OrderState)).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError when events is not an array', () => {
    expect(() => replay(null as unknown as OrderEvent[])).toThrow(InvalidTransitionError);
    expect(() => replay({} as unknown as OrderEvent[])).toThrow(InvalidTransitionError);
  });

  it('does not mutate the input event list', () => {
    const events = [ev('pay'), ev('ship')];
    const snapshot = JSON.stringify(events);
    replay(events);
    expect(JSON.stringify(events)).toBe(snapshot);
  });
});
