import { describe, it, expect } from 'vitest';
import {
  canTransition,
  transition,
  replay,
  InvalidTransitionError,
  type OrderState,
  type OrderEvent,
  type OrderEventType,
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

describe('canTransition', () => {
  it.each(ALLOWED)('allows %s --%s--> %s', (from, event) => {
    expect(canTransition(from, event)).toBe(true);
  });

  it('rejects every other state/event combination', () => {
    const allowedKeys = new Set(ALLOWED.map(([s, e]) => `${s}|${e}`));
    for (const state of ALL_STATES) {
      for (const event of ALL_EVENTS) {
        if (!allowedKeys.has(`${state}|${event}`)) {
          expect(canTransition(state, event), `${state} + ${event}`).toBe(false);
        }
      }
    }
  });

  it('refuses shipping an unpaid order', () => {
    expect(canTransition('pending', 'ship')).toBe(false);
  });

  it('refuses refunding a pending or shipped order', () => {
    expect(canTransition('pending', 'refund')).toBe(false);
    expect(canTransition('shipped', 'refund')).toBe(false);
  });

  it('never throws on invalid input and returns false', () => {
    expect(canTransition('nope' as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', 'explode' as OrderEventType)).toBe(false);
    expect(canTransition(undefined as unknown as OrderState, undefined as unknown as OrderEventType)).toBe(false);
    expect(canTransition('__proto__' as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', 'constructor' as OrderEventType)).toBe(false);
    expect(canTransition('toString' as OrderState, 'pay')).toBe(false);
  });
});

describe('transition', () => {
  it.each(ALLOWED)('moves %s --%s--> %s', (from, type, to) => {
    expect(transition(from, { type })).toBe(to);
  });

  it('throws InvalidTransitionError for a disallowed event', () => {
    expect(() => transition('pending', { type: 'ship' })).toThrow(InvalidTransitionError);
  });

  it('throws for terminal states', () => {
    expect(() => transition('cancelled', { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('refunded', { type: 'refund' })).toThrow(InvalidTransitionError);
  });

  it('error carries state and eventType', () => {
    try {
      transition('shipped', { type: 'refund' });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      const e = err as InvalidTransitionError;
      expect(e.name).toBe('InvalidTransitionError');
      expect(e.state).toBe('shipped');
      expect(e.eventType).toBe('refund');
    }
  });

  it('throws for unknown event types from the queue', () => {
    expect(() => transition('pending', { type: 'hack' as OrderEventType })).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: 'constructor' as OrderEventType })).toThrow(InvalidTransitionError);
  });

  it('throws for malformed event values', () => {
    expect(() => transition('pending', null as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', undefined as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', 'pay' as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', {} as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: 42 } as unknown as OrderEvent)).toThrow(InvalidTransitionError);
  });

  it('throws for unknown or malformed current states', () => {
    expect(() => transition('bogus' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition(undefined as unknown as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('does not throw a non-InvalidTransitionError for hostile values', () => {
    const hostile = {
      toString() {
        throw new Error('boom');
      },
    };
    expect(() => transition('pending', { type: hostile as unknown as OrderEventType })).toThrow(
      InvalidTransitionError,
    );
  });
});

describe('replay', () => {
  it('defaults to pending and returns history starting with the initial state', () => {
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

  it('supports the refund-after-payment path', () => {
    expect(replay([{ type: 'pay' }, { type: 'refund' }])).toEqual({
      state: 'refunded',
      history: ['pending', 'paid', 'refunded'],
    });
  });

  it('throws InvalidTransitionError on the first invalid event', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'deliver' }, { type: 'ship' }])).toThrow(InvalidTransitionError);
  });

  it('prevents shipped-but-never-paid orders', () => {
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
  });

  it('throws for a non-array event list', () => {
    expect(() => replay(null as unknown as OrderEvent[])).toThrow(InvalidTransitionError);
    expect(() => replay({ type: 'pay' } as unknown as OrderEvent[])).toThrow(InvalidTransitionError);
  });

  it('throws for an invalid initial state', () => {
    expect(() => replay([], 'shipped2' as OrderState)).toThrow(InvalidTransitionError);
  });

  it('throws for a malformed event inside the list', () => {
    expect(() => replay([{ type: 'pay' }, null as unknown as OrderEvent])).toThrow(InvalidTransitionError);
  });
});
