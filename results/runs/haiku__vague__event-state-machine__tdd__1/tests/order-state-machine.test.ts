import { describe, it, expect } from 'vitest';
import {
  canTransition,
  transition,
  replay,
  InvalidTransitionError,
  type OrderState,
  type OrderEventType,
} from '../src/index';

// Cast helper for deliberately invalid inputs coming from an untrusted queue.
const untyped = (value: unknown) => value as never;

describe('canTransition', () => {
  // Requirement: normal flow pending -> paid -> shipped -> delivered
  it.each<[OrderState, OrderEventType]>([
    ['pending', 'pay'],
    ['paid', 'ship'],
    ['shipped', 'deliver'],
  ])('allows %s + %s', (state, event) => {
    expect(canTransition(state, event)).toBe(true);
  });

  // Requirement: a pending order can be cancelled
  it('allows cancelling a pending order', () => {
    expect(canTransition('pending', 'cancel')).toBe(true);
  });

  // Requirement: paid-but-not-shipped or delivered orders can be refunded
  it.each<OrderState>(['paid', 'delivered'])('allows refunding a %s order', (state) => {
    expect(canTransition(state, 'refund')).toBe(true);
  });

  // Requirement: nothing else is allowed
  it.each<[OrderState, OrderEventType]>([
    ['pending', 'ship'],
    ['pending', 'deliver'],
    ['pending', 'refund'],
    ['paid', 'pay'],
    ['paid', 'cancel'],
    ['paid', 'deliver'],
    ['shipped', 'refund'],
    ['shipped', 'cancel'],
    ['shipped', 'pay'],
    ['delivered', 'pay'],
    ['delivered', 'ship'],
    ['delivered', 'cancel'],
    ['cancelled', 'pay'],
    ['cancelled', 'refund'],
    ['refunded', 'refund'],
    ['refunded', 'cancel'],
  ])('rejects %s + %s', (state, event) => {
    expect(canTransition(state, event)).toBe(false);
  });

  // Requirement: never throws, even for untrusted input
  it('returns false instead of throwing for unknown or malformed input', () => {
    expect(canTransition(untyped('bogus'), 'pay')).toBe(false);
    expect(canTransition('pending', untyped('bogus'))).toBe(false);
    expect(canTransition(untyped(null), untyped(undefined))).toBe(false);
    expect(canTransition(untyped(42), untyped({}))).toBe(false);
    expect(canTransition(untyped('__proto__'), untyped('constructor'))).toBe(false);
  });
});

describe('transition', () => {
  // Requirement: valid events move the order to the next state
  it('moves through the normal flow', () => {
    expect(transition('pending', { type: 'pay' })).toBe('paid');
    expect(transition('paid', { type: 'ship' })).toBe('shipped');
    expect(transition('shipped', { type: 'deliver' })).toBe('delivered');
  });

  it('cancels a pending order and refunds paid or delivered orders', () => {
    expect(transition('pending', { type: 'cancel' })).toBe('cancelled');
    expect(transition('paid', { type: 'refund' })).toBe('refunded');
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
  });

  // Requirement: anything invalid must throw InvalidTransitionError
  it('throws InvalidTransitionError for an impossible transition', () => {
    expect(() => transition('shipped', { type: 'refund' })).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: 'ship' })).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError from terminal states', () => {
    expect(() => transition('cancelled', { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('refunded', { type: 'refund' })).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for unknown event types', () => {
    expect(() => transition('pending', untyped({ type: 'teleport' }))).toThrow(
      InvalidTransitionError,
    );
  });

  it('throws InvalidTransitionError for malformed events', () => {
    expect(() => transition('pending', untyped(null))).toThrow(InvalidTransitionError);
    expect(() => transition('pending', untyped(undefined))).toThrow(InvalidTransitionError);
    expect(() => transition('pending', untyped('pay'))).toThrow(InvalidTransitionError);
    expect(() => transition('pending', untyped({}))).toThrow(InvalidTransitionError);
    expect(() => transition('pending', untyped({ type: 42 }))).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for unknown states', () => {
    expect(() => transition(untyped('bogus'), { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition(untyped(null), { type: 'pay' })).toThrow(InvalidTransitionError);
  });
});

describe('replay', () => {
  // Requirement: starts from pending by default and returns final state + history
  it('replays a full order lifecycle from pending by default', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  it('history includes the initial state even for an empty event list', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });

  it('starts from a custom initial state when given one', () => {
    expect(replay([{ type: 'refund' }], 'delivered')).toEqual({
      state: 'refunded',
      history: ['delivered', 'refunded'],
    });
  });

  it('records the history of a cancelled order', () => {
    expect(replay([{ type: 'cancel' }])).toEqual({
      state: 'cancelled',
      history: ['pending', 'cancelled'],
    });
  });

  // Requirement: invalid events in the list must throw InvalidTransitionError
  it('throws InvalidTransitionError when any event in the list is invalid', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'refund' }, { type: 'ship' }])).toThrow(
      InvalidTransitionError,
    );
  });

  it('throws InvalidTransitionError for a malformed event in the list', () => {
    expect(() => replay([{ type: 'pay' }, untyped(null)])).toThrow(InvalidTransitionError);
    expect(() => replay([untyped(undefined)])).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError when the events value is not an array', () => {
    expect(() => replay(untyped('pay'))).toThrow(InvalidTransitionError);
    expect(() => replay(untyped(null))).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for an unknown initial state', () => {
    expect(() => replay([], untyped('bogus'))).toThrow(InvalidTransitionError);
  });
});

describe('InvalidTransitionError', () => {
  it('is an Error carrying the state and event type that were rejected', () => {
    const err = new InvalidTransitionError('shipped', 'refund');
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(InvalidTransitionError);
    expect(err.name).toBe('InvalidTransitionError');
    expect(err.state).toBe('shipped');
    expect(err.eventType).toBe('refund');
    expect(err.message).toContain('refund');
    expect(err.message).toContain('shipped');
  });

  it('is thrown with the offending state and event type', () => {
    try {
      transition('shipped', { type: 'refund' });
      expect.unreachable('transition should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      expect((err as InvalidTransitionError).state).toBe('shipped');
      expect((err as InvalidTransitionError).eventType).toBe('refund');
    }
  });
});
