import { describe, it, expect } from 'vitest';
import {
  canTransition,
  transition,
  replay,
  InvalidTransitionError,
  type OrderState,
  type OrderEventType,
} from '../src/index';

const ALL_STATES: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const ALL_EVENTS: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

const ALLOWED: Array<[OrderState, OrderEventType, OrderState]> = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];

describe('canTransition', () => {
  it.each(ALLOWED)('allows %s --%s--> %s', (from, event) => {
    expect(canTransition(from, event)).toBe(true);
  });

  it('rejects every other state/event combination', () => {
    const allowedKeys = new Set(ALLOWED.map(([s, e]) => `${s}:${e}`));
    for (const state of ALL_STATES) {
      for (const event of ALL_EVENTS) {
        if (!allowedKeys.has(`${state}:${event}`)) {
          expect(canTransition(state, event), `${state}:${event}`).toBe(false);
        }
      }
    }
  });

  it('rejects shipping an unpaid order', () => {
    expect(canTransition('pending', 'ship')).toBe(false);
  });

  it('rejects refunding a shipped order (not yet delivered)', () => {
    expect(canTransition('shipped', 'refund')).toBe(false);
  });

  it('never throws, even for unknown values', () => {
    expect(canTransition('bogus' as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', 'explode' as OrderEventType)).toBe(false);
    expect(canTransition('pending', '__proto__' as OrderEventType)).toBe(false);
    expect(canTransition('pending', 'toString' as OrderEventType)).toBe(false);
    expect(canTransition(undefined as unknown as OrderState, undefined as unknown as OrderEventType)).toBe(false);
  });
});

describe('transition', () => {
  it.each(ALLOWED)('moves %s --%s--> %s', (from, event, to) => {
    expect(transition(from, { type: event })).toBe(to);
  });

  it('throws InvalidTransitionError for a disallowed event', () => {
    expect(() => transition('pending', { type: 'ship' })).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError from a terminal state', () => {
    expect(() => transition('cancelled', { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('refunded', { type: 'refund' })).toThrow(InvalidTransitionError);
  });

  it('exposes the state and event type on the error', () => {
    try {
      transition('shipped', { type: 'cancel' });
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      const e = err as InvalidTransitionError;
      expect(e.name).toBe('InvalidTransitionError');
      expect(e.state).toBe('shipped');
      expect(e.eventType).toBe('cancel');
    }
  });

  it('rejects an unknown event type from the queue', () => {
    expect(() => transition('pending', { type: 'hack' as OrderEventType })).toThrow(InvalidTransitionError);
  });

  it('rejects a malformed event', () => {
    expect(() => transition('pending', null as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', 'pay' as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', {} as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: 42 } as unknown as OrderEvent)).toThrow(InvalidTransitionError);
  });

  it('rejects an unknown current state', () => {
    expect(() => transition('lost' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('does not treat inherited properties as transitions', () => {
    expect(() => transition('pending', { type: 'constructor' as OrderEventType })).toThrow(InvalidTransitionError);
  });
});

describe('replay', () => {
  it('defaults to starting from pending and returns the full history', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  it('returns only the initial state for an empty event list', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });

  it('honours a custom initial state', () => {
    expect(replay([{ type: 'refund' }], 'delivered')).toEqual({
      state: 'refunded',
      history: ['delivered', 'refunded'],
    });
  });

  it('records a cancellation', () => {
    expect(replay([{ type: 'cancel' }])).toEqual({
      state: 'cancelled',
      history: ['pending', 'cancelled'],
    });
  });

  it('throws if any event in the sequence is invalid', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'deliver' }])).toThrow(InvalidTransitionError);
  });

  it('rejects shipped-but-never-paid sequences', () => {
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
  });

  it('rejects events after a terminal state', () => {
    expect(() => replay([{ type: 'cancel' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
  });

  it('rejects an unknown initial state', () => {
    expect(() => replay([], 'nope' as OrderState)).toThrow(InvalidTransitionError);
  });

  it('rejects a non-array events value', () => {
    expect(() => replay(null as unknown as OrderEvent[])).toThrow(InvalidTransitionError);
    expect(() => replay('pay' as unknown as OrderEvent[])).toThrow(InvalidTransitionError);
  });
});
