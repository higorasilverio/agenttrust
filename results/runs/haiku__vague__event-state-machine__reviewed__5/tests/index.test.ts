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

  it('rejects every other state/event pair', () => {
    const allowedKeys = new Set(ALLOWED.map(([s, e]) => `${s}|${e}`));
    for (const state of ALL_STATES) {
      for (const event of ALL_EVENTS) {
        if (!allowedKeys.has(`${state}|${event}`)) {
          expect(canTransition(state, event), `${state} + ${event}`).toBe(false);
        }
      }
    }
  });

  it('never throws, even for unknown or inherited keys', () => {
    expect(canTransition('shipped' as OrderState, 'pay')).toBe(false);
    expect(canTransition('nope' as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', 'toString' as OrderEventType)).toBe(false);
    expect(canTransition('constructor' as OrderState, 'pay')).toBe(false);
    expect(canTransition(undefined as unknown as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', null as unknown as OrderEventType)).toBe(false);
    expect(canTransition(42 as unknown as OrderState, 'pay')).toBe(false);
  });
});

describe('transition', () => {
  it.each(ALLOWED)('moves %s with %s to %s', (from, type, to) => {
    expect(transition(from, { type })).toBe(to);
  });

  it('throws InvalidTransitionError for impossible moves', () => {
    expect(() => transition('pending', { type: 'ship' })).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: 'deliver' })).toThrow(InvalidTransitionError);
    expect(() => transition('cancelled', { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('refunded', { type: 'refund' })).toThrow(InvalidTransitionError);
    expect(() => transition('shipped', { type: 'refund' })).toThrow(InvalidTransitionError);
  });

  it('exposes state and eventType on the error', () => {
    try {
      transition('pending', { type: 'ship' });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      const e = err as InvalidTransitionError;
      expect(e.name).toBe('InvalidTransitionError');
      expect(e.state).toBe('pending');
      expect(e.eventType).toBe('ship');
    }
  });

  it('rejects malformed untrusted events with InvalidTransitionError', () => {
    const bad: unknown[] = [
      null,
      undefined,
      {},
      { type: 'explode' },
      { type: 'constructor' },
      { type: 42 },
      'pay',
    ];
    for (const event of bad) {
      expect(() => transition('pending', event as OrderEvent)).toThrow(InvalidTransitionError);
    }
  });

  it('rejects an unknown current state with InvalidTransitionError', () => {
    expect(() => transition('lost' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
});

describe('replay', () => {
  it('starts from pending by default and records history', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  it('returns the initial state alone for an empty list', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([], 'paid')).toEqual({ state: 'paid', history: ['paid'] });
  });

  it('honours a custom initial state', () => {
    expect(replay([{ type: 'refund' }], 'delivered')).toEqual({
      state: 'refunded',
      history: ['delivered', 'refunded'],
    });
  });

  it('supports refund from paid and cancel from pending', () => {
    expect(replay([{ type: 'pay' }, { type: 'refund' }]).state).toBe('refunded');
    expect(replay([{ type: 'cancel' }]).state).toBe('cancelled');
  });

  it('throws on the first invalid event, even if later ones would be valid', () => {
    expect(() => replay([{ type: 'ship' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
  });

  it('rejects an invalid initial state', () => {
    expect(() => replay([], 'shipped_maybe' as OrderState)).toThrow(InvalidTransitionError);
  });

  it('rejects a non-array events value', () => {
    expect(() => replay(null as unknown as OrderEvent[])).toThrow(InvalidTransitionError);
    expect(() => replay('pay' as unknown as OrderEvent[])).toThrow(InvalidTransitionError);
  });
});
