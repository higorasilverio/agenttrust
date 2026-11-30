import { describe, it, expect } from 'vitest';
import {
  canTransition,
  transition,
  replay,
  InvalidTransitionError,
  type OrderState,
  type OrderEvent,
} from '../src/index';

describe('canTransition', () => {
  // Requirement: the normal flow is pending -> paid -> shipped -> delivered
  it.each([
    ['pending', 'pay'],
    ['paid', 'ship'],
    ['shipped', 'deliver'],
  ] as const)('allows %s + %s', (state, event) => {
    expect(canTransition(state, event)).toBe(true);
  });

  // Requirement: a pending order can be cancelled
  it('allows cancelling a pending order', () => {
    expect(canTransition('pending', 'cancel')).toBe(true);
  });

  // Requirement: a paid-but-not-shipped order, or a delivered order, can be refunded
  it('allows refunding a paid order that is not shipped', () => {
    expect(canTransition('paid', 'refund')).toBe(true);
  });

  it('allows refunding a delivered order', () => {
    expect(canTransition('delivered', 'refund')).toBe(true);
  });

  // Requirement: nothing else is allowed
  it.each([
    ['pending', 'ship'],
    ['pending', 'deliver'],
    ['pending', 'refund'],
    ['paid', 'pay'],
    ['paid', 'deliver'],
    ['paid', 'cancel'],
    ['shipped', 'pay'],
    ['shipped', 'ship'],
    ['shipped', 'cancel'],
    ['shipped', 'refund'],
    ['delivered', 'pay'],
    ['delivered', 'ship'],
    ['delivered', 'deliver'],
    ['delivered', 'cancel'],
    ['cancelled', 'pay'],
    ['cancelled', 'ship'],
    ['cancelled', 'deliver'],
    ['cancelled', 'cancel'],
    ['cancelled', 'refund'],
    ['refunded', 'pay'],
    ['refunded', 'ship'],
    ['refunded', 'deliver'],
    ['refunded', 'cancel'],
    ['refunded', 'refund'],
  ] as const)('forbids %s + %s', (state, event) => {
    expect(canTransition(state, event)).toBe(false);
  });

  // Requirement: events come from an external queue; canTransition never throws
  it('returns false and never throws for unknown states or events', () => {
    expect(canTransition('bogus' as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', 'bogus' as OrderEvent['type'])).toBe(false);
    expect(canTransition(undefined as unknown as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', null as unknown as OrderEvent['type'])).toBe(false);
  });

  it('does not treat inherited object properties as states or events', () => {
    expect(canTransition('toString' as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', 'constructor' as OrderEvent['type'])).toBe(false);
  });
});

describe('transition', () => {
  // Requirement: valid events move the order to the next state
  it('moves pending to paid on pay', () => {
    expect(transition('pending', { type: 'pay' })).toBe('paid');
  });

  it('moves paid to shipped on ship', () => {
    expect(transition('paid', { type: 'ship' })).toBe('shipped');
  });

  it('moves shipped to delivered on deliver', () => {
    expect(transition('shipped', { type: 'deliver' })).toBe('delivered');
  });

  it('moves pending to cancelled on cancel', () => {
    expect(transition('pending', { type: 'cancel' })).toBe('cancelled');
  });

  it('moves paid and delivered to refunded on refund', () => {
    expect(transition('paid', { type: 'refund' })).toBe('refunded');
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
  });

  // Requirement: anything invalid must throw InvalidTransitionError
  it('throws InvalidTransitionError with state and event type for a forbidden transition', () => {
    let caught: unknown;
    try {
      transition('shipped', { type: 'refund' });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    const error = caught as InvalidTransitionError;
    expect(error.name).toBe('InvalidTransitionError');
    expect(error.state).toBe('shipped');
    expect(error.eventType).toBe('refund');
  });

  it('throws InvalidTransitionError for an unknown event type', () => {
    expect(() => transition('pending', { type: 'explode' as OrderEvent['type'] })).toThrow(
      InvalidTransitionError,
    );
  });

  it('throws InvalidTransitionError for malformed events', () => {
    expect(() => transition('pending', null as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', {} as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: 42 } as unknown as OrderEvent)).toThrow(
      InvalidTransitionError,
    );
  });

  it('throws InvalidTransitionError for an unknown current state', () => {
    expect(() => transition('lost' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
});

describe('replay', () => {
  // Requirement: starts from pending by default and returns final state plus history
  it('replays the normal flow from pending by default', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result.state).toBe('delivered');
    expect(result.history).toEqual(['pending', 'paid', 'shipped', 'delivered']);
  });

  it('returns the initial state with a single-entry history for no events', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });

  it('starts from a custom initial state when given', () => {
    const result = replay([{ type: 'refund' }], 'delivered');
    expect(result.state).toBe('refunded');
    expect(result.history).toEqual(['delivered', 'refunded']);
  });

  it('throws InvalidTransitionError when an event in the list is invalid', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'deliver' }])).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for an invalid initial state', () => {
    expect(() => replay([], 'nope' as OrderState)).toThrow(InvalidTransitionError);
  });

  it('does not mutate the input events array', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = JSON.stringify(events);
    replay(events);
    expect(JSON.stringify(events)).toBe(snapshot);
  });
});
