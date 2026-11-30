import { describe, it, expect } from 'vitest';
import {
  canTransition,
  transition,
  replay,
  InvalidTransitionError,
  type OrderState,
  type OrderEventType,
  type OrderEvent,
} from '../src/index';

const VALID: [OrderState, OrderEventType, OrderState][] = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];

const ALL_STATES: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const ALL_EVENTS: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

describe('canTransition', () => {
  it.each(VALID)('is true for %s --%s--> %s', (state, event) => {
    expect(canTransition(state, event)).toBe(true);
  });

  it('is false for every other state/event combination', () => {
    const validKeys = new Set(VALID.map(([s, e]) => `${s}|${e}`));
    for (const state of ALL_STATES) {
      for (const event of ALL_EVENTS) {
        if (!validKeys.has(`${state}|${event}`)) {
          expect(canTransition(state, event), `${state} + ${event}`).toBe(false);
        }
      }
    }
  });

  it('rejects a paid order being cancelled', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
  });

  it('accepts no event from terminal states', () => {
    for (const event of ALL_EVENTS) {
      expect(canTransition('cancelled', event)).toBe(false);
      expect(canTransition('refunded', event)).toBe(false);
    }
  });

  it('never throws for unknown runtime values', () => {
    const bogusState = 'bogus' as unknown as OrderState;
    const bogusEvent = 'bogus' as unknown as OrderEventType;
    expect(() => canTransition(bogusState, 'pay')).not.toThrow();
    expect(canTransition(bogusState, 'pay')).toBe(false);
    expect(canTransition('pending', bogusEvent)).toBe(false);
    expect(canTransition(undefined as unknown as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', null as unknown as OrderEventType)).toBe(false);
  });

  it('does not treat Object.prototype keys as transitions', () => {
    for (const key of ['constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      expect(canTransition('pending', key as OrderEventType)).toBe(false);
      expect(canTransition(key as OrderState, 'pay')).toBe(false);
    }
  });
});

describe('transition', () => {
  it.each(VALID)('returns the next state for %s --%s--> %s', (state, event, next) => {
    expect(transition(state, { type: event })).toBe(next);
  });

  it('throws InvalidTransitionError with state and eventType for an invalid transition', () => {
    let caught: unknown;
    try {
      transition('paid', { type: 'cancel' });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    expect(caught).toBeInstanceOf(Error);
    const err = caught as InvalidTransitionError;
    expect(err.state).toBe('paid');
    expect(err.eventType).toBe('cancel');
  });

  it('throws for terminal states', () => {
    expect(() => transition('cancelled', { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('refunded', { type: 'refund' })).toThrow(InvalidTransitionError);
  });

  it('throws for unknown runtime states and event types', () => {
    expect(() => transition('shipped' as OrderState, { type: 'bogus' as OrderEventType })).toThrow(
      InvalidTransitionError,
    );
    expect(() => transition('nope' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: 'constructor' as OrderEventType })).toThrow(
      InvalidTransitionError,
    );
    expect(() => transition('__proto__' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError when the event is malformed', () => {
    expect(() => transition('pending', undefined as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', {} as OrderEvent)).toThrow(InvalidTransitionError);
  });
});

describe('replay', () => {
  it('defaults the initial state to pending', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }]);
    expect(result).toEqual({
      state: 'shipped',
      history: ['pending', 'paid', 'shipped'],
    });
  });

  it('returns only the initial state in history for an empty event list', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([], 'paid')).toEqual({ state: 'paid', history: ['paid'] });
  });

  it('uses a custom initial state', () => {
    expect(replay([{ type: 'ship' }, { type: 'deliver' }], 'paid')).toEqual({
      state: 'delivered',
      history: ['paid', 'shipped', 'delivered'],
    });
  });

  it('follows a full lifecycle with a refund after delivery', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }];
    const result = replay(events);
    expect(result.state).toBe('refunded');
    expect(result.history).toHaveLength(events.length + 1);
    expect(result.history).toEqual(['pending', 'paid', 'shipped', 'delivered', 'refunded']);
  });

  it('throws InvalidTransitionError on the first invalid event', () => {
    const events: OrderEvent[] = [{ type: 'ship' }, { type: 'pay' }, { type: 'cancel' }];
    let caught: unknown;
    try {
      replay(events);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    expect((caught as InvalidTransitionError).state).toBe('pending');
    expect((caught as InvalidTransitionError).eventType).toBe('ship');
  });

  it('reports the later invalid event with the state it was applied to', () => {
    try {
      replay([{ type: 'pay' }, { type: 'cancel' }]);
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      expect((err as InvalidTransitionError).state).toBe('paid');
      expect((err as InvalidTransitionError).eventType).toBe('cancel');
    }
  });

  it('does not modify its input events array or event objects', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = JSON.parse(JSON.stringify(events));
    const frozen = Object.freeze(events.map((e) => Object.freeze({ ...e })));
    replay(frozen);
    expect(events).toEqual(snapshot);
    expect(frozen).toEqual(snapshot);
  });
});
