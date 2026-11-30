import { describe, it, expect } from 'vitest';
import {
  canTransition,
  transition,
  replay,
  InvalidTransitionError,
  type OrderState,
  type OrderEventType,
} from '../src/index';

describe('canTransition', () => {
  it('allows the normal flow and the allowed cancel/refund paths', () => {
    expect(canTransition('pending', 'pay')).toBe(true);
    expect(canTransition('paid', 'ship')).toBe(true);
    expect(canTransition('shipped', 'deliver')).toBe(true);
    expect(canTransition('pending', 'cancel')).toBe(true);
    expect(canTransition('paid', 'refund')).toBe(true);
    expect(canTransition('delivered', 'refund')).toBe(true);
  });

  it('rejects every other state/event pair', () => {
    expect(canTransition('pending', 'ship')).toBe(false);
    expect(canTransition('pending', 'deliver')).toBe(false);
    expect(canTransition('pending', 'refund')).toBe(false);
    expect(canTransition('paid', 'pay')).toBe(false);
    expect(canTransition('paid', 'cancel')).toBe(false);
    expect(canTransition('paid', 'deliver')).toBe(false);
    expect(canTransition('shipped', 'refund')).toBe(false);
    expect(canTransition('shipped', 'cancel')).toBe(false);
    expect(canTransition('shipped', 'pay')).toBe(false);
    expect(canTransition('delivered', 'cancel')).toBe(false);
    expect(canTransition('delivered', 'ship')).toBe(false);
  });

  it('has no outgoing transitions from cancelled or refunded', () => {
    const events: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
    for (const event of events) {
      expect(canTransition('cancelled', event)).toBe(false);
      expect(canTransition('refunded', event)).toBe(false);
    }
  });

  it('never throws and answers false for invalid input', () => {
    const bogusState = 'teleported' as OrderState;
    const bogusEvent = 'explode' as OrderEventType;
    expect(() => canTransition(bogusState, 'pay')).not.toThrow();
    expect(canTransition(bogusState, 'pay')).toBe(false);
    expect(canTransition('pending', bogusEvent)).toBe(false);
    expect(canTransition(undefined as unknown as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', null as unknown as OrderEventType)).toBe(false);
    expect(canTransition('toString' as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', '__proto__' as OrderEventType)).toBe(false);
  });
});

describe('transition', () => {
  it('returns the next state for a valid event', () => {
    expect(transition('pending', { type: 'pay' })).toBe('paid');
    expect(transition('paid', { type: 'ship' })).toBe('shipped');
    expect(transition('shipped', { type: 'deliver' })).toBe('delivered');
    expect(transition('pending', { type: 'cancel' })).toBe('cancelled');
    expect(transition('paid', { type: 'refund' })).toBe('refunded');
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
  });

  it('throws InvalidTransitionError with state and event for an impossible move', () => {
    let caught: unknown;
    try {
      transition('pending', { type: 'ship' });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    const error = caught as InvalidTransitionError;
    expect(error.state).toBe('pending');
    expect(error.eventType).toBe('ship');
  });

  it('throws InvalidTransitionError for an unknown state', () => {
    expect(() => transition('lost' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for a malformed or unknown event', () => {
    expect(() => transition('pending', null as never)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', undefined as never)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', {} as never)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: 42 } as never)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: 'pay2' } as never)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: 'toString' } as never)).toThrow(InvalidTransitionError);
  });
});

describe('replay', () => {
  it('starts from pending by default and returns the final state and history', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result.state).toBe('delivered');
    expect(result.history).toEqual(['pending', 'paid', 'shipped', 'delivered']);
  });

  it('returns the initial state and a one-item history for an empty list', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([], 'paid')).toEqual({ state: 'paid', history: ['paid'] });
  });

  it('starts from a custom initial state when given', () => {
    const result = replay([{ type: 'refund' }], 'delivered');
    expect(result.state).toBe('refunded');
    expect(result.history).toEqual(['delivered', 'refunded']);
  });

  it('throws InvalidTransitionError when any event is impossible', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'deliver' }])).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for a malformed event in the list', () => {
    expect(() => replay([{ type: 'pay' }, null as never])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }, { type: 'nope' } as never])).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for an invalid initial state or non-array input', () => {
    expect(() => replay([], 'lost' as OrderState)).toThrow(InvalidTransitionError);
    expect(() => replay(undefined as never)).toThrow(InvalidTransitionError);
  });
});
