import { describe, expect, it } from 'vitest';
import {
  canTransition,
  replay,
  transition,
  InvalidTransitionError,
  type OrderEvent,
  type OrderState,
  type OrderEventType,
} from '../src/index';

const ALL_STATES: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const ALL_EVENTS: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

const ALLOWED: [OrderState, OrderEventType, OrderState][] = [
  ['pending', 'pay', 'paid'],
  ['paid', 'ship', 'shipped'],
  ['shipped', 'deliver', 'delivered'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'refund', 'refunded'],
  ['delivered', 'refund', 'refunded'],
];

function isAllowed(state: OrderState, event: OrderEventType): boolean {
  return ALLOWED.some(([s, e]) => s === state && e === event);
}

describe('canTransition', () => {
  it.each(ALLOWED)('allows %s + %s', (state, event) => {
    expect(canTransition(state, event)).toBe(true);
  });

  it('rejects every combination not in the allowed list', () => {
    for (const state of ALL_STATES) {
      for (const event of ALL_EVENTS) {
        expect(canTransition(state, event)).toBe(isAllowed(state, event));
      }
    }
  });

  it('refuses to refund a shipped order', () => {
    expect(canTransition('shipped', 'refund')).toBe(false);
  });

  it('refuses to cancel a paid order', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
  });

  it('never throws for unknown or malformed values', () => {
    expect(canTransition('bogus' as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', 'toString' as OrderEventType)).toBe(false);
    expect(canTransition('pending', '__proto__' as OrderEventType)).toBe(false);
    expect(canTransition(undefined as unknown as OrderState, undefined as unknown as OrderEventType)).toBe(false);
    expect(canTransition(null as unknown as OrderState, 42 as unknown as OrderEventType)).toBe(false);
  });
});

describe('transition', () => {
  it.each(ALLOWED)('moves %s + %s to %s', (state, event, next) => {
    expect(transition(state, { type: event })).toBe(next);
  });

  it('throws InvalidTransitionError for a disallowed transition', () => {
    expect(() => transition('pending', { type: 'ship' })).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for every disallowed combination', () => {
    for (const state of ALL_STATES) {
      for (const event of ALL_EVENTS) {
        if (isAllowed(state, event)) continue;
        expect(() => transition(state, { type: event })).toThrow(InvalidTransitionError);
      }
    }
  });

  it('exposes the state and event type on the error', () => {
    try {
      transition('shipped', { type: 'refund' });
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      const e = err as InvalidTransitionError;
      expect(e.name).toBe('InvalidTransitionError');
      expect(e.state).toBe('shipped');
      expect(e.eventType).toBe('refund');
    }
  });

  it('throws InvalidTransitionError for an unknown event type', () => {
    expect(() => transition('pending', { type: 'explode' as OrderEventType })).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for inherited property names as event types', () => {
    expect(() => transition('pending', { type: 'toString' as OrderEventType })).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: 'constructor' as OrderEventType })).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for a malformed event', () => {
    expect(() => transition('pending', null as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', undefined as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', 'pay' as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', {} as OrderEvent)).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError when reading the event throws', () => {
    const hostile = {
      get type(): never {
        throw new Error('boom');
      },
    } as unknown as OrderEvent;
    expect(() => transition('pending', hostile)).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for an invalid state', () => {
    expect(() => transition('bogus' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('does not throw a raw error when the state cannot be stringified', () => {
    const weird = Object.create(null) as OrderState;
    expect(() => transition(weird, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
});

describe('replay', () => {
  it('starts from pending by default and returns the full history', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  it('returns the initial state alone for an empty event list', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([], 'paid')).toEqual({ state: 'paid', history: ['paid'] });
  });

  it('starts from a custom initial state', () => {
    const result = replay([{ type: 'refund' }], 'delivered');
    expect(result).toEqual({ state: 'refunded', history: ['delivered', 'refunded'] });
  });

  it('supports the refund-after-payment path', () => {
    expect(replay([{ type: 'pay' }, { type: 'refund' }])).toEqual({
      state: 'refunded',
      history: ['pending', 'paid', 'refunded'],
    });
  });

  it('supports cancellation from pending', () => {
    expect(replay([{ type: 'cancel' }])).toEqual({
      state: 'cancelled',
      history: ['pending', 'cancelled'],
    });
  });

  it('throws InvalidTransitionError on an impossible sequence (shipped but never paid)', () => {
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError when any event in the middle is invalid', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'cancel' }, { type: 'ship' }])).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError when no event may follow a terminal state', () => {
    expect(() => replay([{ type: 'cancel' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }, { type: 'refund' }, { type: 'ship' }])).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for an invalid initial state', () => {
    expect(() => replay([], 'bogus' as OrderState)).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError when events is not an array', () => {
    expect(() => replay(null as unknown as OrderEvent[])).toThrow(InvalidTransitionError);
    expect(() => replay('pay' as unknown as OrderEvent[])).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for a malformed event inside the list', () => {
    expect(() => replay([{ type: 'pay' }, null as unknown as OrderEvent])).toThrow(InvalidTransitionError);
  });
});
