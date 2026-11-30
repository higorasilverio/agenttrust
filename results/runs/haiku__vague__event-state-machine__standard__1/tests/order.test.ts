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

const ALLOWED: [OrderState, OrderEventType, OrderState][] = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];

const allowedSet = new Set(ALLOWED.map(([s, e]) => `${s}:${e}`));

describe('canTransition', () => {
  it.each(ALLOWED)('allows %s --%s--> %s', (state, event) => {
    expect(canTransition(state, event)).toBe(true);
  });

  it('rejects every pair that is not in the spec', () => {
    for (const state of ALL_STATES) {
      for (const event of ALL_EVENTS) {
        if (allowedSet.has(`${state}:${event}`)) continue;
        expect(canTransition(state, event), `${state} + ${event}`).toBe(false);
      }
    }
  });

  it('never throws, even for unknown values', () => {
    const bad = [undefined, null, 42, {}, 'nope', Symbol('x')] as unknown as OrderState;
    expect(() => canTransition(bad, 'pay')).not.toThrow();
    expect(canTransition(bad, 'pay')).toBe(false);
    expect(canTransition('pending', 'teleport' as unknown as OrderEventType)).toBe(false);
  });

  it('cannot ship an unpaid order', () => {
    expect(canTransition('pending', 'ship')).toBe(false);
  });

  it('cannot refund a pending or shipped order', () => {
    expect(canTransition('pending', 'refund')).toBe(false);
    expect(canTransition('shipped', 'refund')).toBe(false);
  });

  it('cannot cancel a paid order', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
  });
});

describe('transition', () => {
  it.each(ALLOWED)('moves %s --%s--> %s', (state, event, next) => {
    expect(transition(state, { type: event })).toBe(next);
  });

  it('throws InvalidTransitionError for a forbidden transition', () => {
    expect(() => transition('pending', { type: 'ship' })).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError from a terminal state', () => {
    expect(() => transition('cancelled', { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('refunded', { type: 'refund' })).toThrow(InvalidTransitionError);
  });

  it('exposes the state and event type on the error', () => {
    try {
      transition('shipped', { type: 'refund' });
      expect.fail('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      const e = err as InvalidTransitionError;
      expect(e.name).toBe('InvalidTransitionError');
      expect(e.state).toBe('shipped');
      expect(e.eventType).toBe('refund');
    }
  });

  it('throws InvalidTransitionError for malformed events', () => {
    const malformed: unknown[] = [null, undefined, 'pay', 42, {}, { type: 'teleport' }, { type: 7 }, []];
    for (const event of malformed) {
      expect(() => transition('pending', event as never), JSON.stringify(event)).toThrow(InvalidTransitionError);
    }
  });

  it('throws InvalidTransitionError for an invalid current state', () => {
    expect(() => transition('lost' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
});

describe('replay', () => {
  it('defaults to starting from pending', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });

  it('runs the normal flow to delivered', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  it('supports a custom initial state', () => {
    expect(replay([{ type: 'deliver' }], 'shipped')).toEqual({
      state: 'delivered',
      history: ['shipped', 'delivered'],
    });
  });

  it('returns the initial state alone when there are no events', () => {
    expect(replay([], 'paid')).toEqual({ state: 'paid', history: ['paid'] });
  });

  it('allows a refund after delivery', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }]).state).toBe('refunded');
  });

  it('throws InvalidTransitionError on the first impossible event', () => {
    // shipped but never paid
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
  });

  it('throws when an event is invalid partway through', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
  });

  it('throws for an invalid initial state', () => {
    expect(() => replay([], 'lost' as OrderState)).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError when events is not an array', () => {
    expect(() => replay(null as unknown as never[])).toThrow(InvalidTransitionError);
    expect(() => replay('pay' as unknown as never[])).toThrow(InvalidTransitionError);
  });

  it('throws for a malformed event in the list', () => {
    expect(() => replay([{ type: 'pay' }, null as never])).toThrow(InvalidTransitionError);
  });
});
