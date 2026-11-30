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

const VALID: Array<[OrderState, OrderEventType, OrderState]> = [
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
  it.each(VALID)('allows %s --%s--> %s', (state, event) => {
    expect(canTransition(state, event)).toBe(true);
  });

  it('rejects every combination not in the table', () => {
    const valid = new Set(VALID.map(([s, e]) => `${s}|${e}`));
    for (const state of ALL_STATES) {
      for (const event of ALL_EVENTS) {
        const expected = valid.has(`${state}|${event}`);
        expect(canTransition(state, event), `${state} + ${event}`).toBe(expected);
      }
    }
  });

  it('rejects a paid order being cancelled', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
  });

  it('accepts no event in terminal states', () => {
    for (const event of ALL_EVENTS) {
      expect(canTransition('cancelled', event)).toBe(false);
      expect(canTransition('refunded', event)).toBe(false);
    }
  });

  it('never throws for unknown runtime values', () => {
    const weird: unknown[] = ['unknown', '', 'constructor', '__proto__', 'toString', null, undefined, 42, {}, Symbol('x')];
    for (const value of weird) {
      expect(() => canTransition(value as OrderState, 'pay')).not.toThrow();
      expect(() => canTransition('pending', value as OrderEventType)).not.toThrow();
      expect(canTransition(value as OrderState, 'pay')).toBe(false);
      expect(canTransition('pending', value as OrderEventType)).toBe(false);
    }
  });
});

describe('transition', () => {
  it.each(VALID)('moves %s --%s--> %s', (state, event, next) => {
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
    const error = caught as InvalidTransitionError;
    expect(error.state).toBe('paid');
    expect(error.eventType).toBe('cancel');
    expect(error.name).toBe('InvalidTransitionError');
  });

  it('throws for events on terminal states', () => {
    expect(() => transition('cancelled', { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('refunded', { type: 'refund' })).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for unknown state or event strings', () => {
    expect(() => transition('shipped' as OrderState, { type: 'bogus' as OrderEventType })).toThrow(
      InvalidTransitionError,
    );
    expect(() => transition('nowhere' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for prototype-named strings', () => {
    for (const bad of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      expect(() => transition('pending', { type: bad as OrderEventType })).toThrow(InvalidTransitionError);
      expect(() => transition(bad as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
    }
  });

  it('throws InvalidTransitionError when the event is malformed', () => {
    expect(() => transition('pending', null as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', {} as OrderEvent)).toThrow(InvalidTransitionError);
  });
});

describe('replay', () => {
  it('starts from pending by default and records history', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }];
    expect(replay(events)).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  it('uses the provided initial state', () => {
    expect(replay([{ type: 'refund' }], 'delivered')).toEqual({
      state: 'refunded',
      history: ['delivered', 'refunded'],
    });
  });

  it('returns only the initial state for an empty event list', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([], 'paid')).toEqual({ state: 'paid', history: ['paid'] });
  });

  it('history has one more entry per event', () => {
    const result = replay([{ type: 'pay' }, { type: 'refund' }]);
    expect(result.history).toHaveLength(3);
  });

  it('throws on the first invalid event', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'cancel' }, { type: 'ship' }];
    let caught: unknown;
    try {
      replay(events);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    expect((caught as InvalidTransitionError).state).toBe('paid');
    expect((caught as InvalidTransitionError).eventType).toBe('cancel');
  });

  it('does not modify its input', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = JSON.parse(JSON.stringify(events));
    replay(events);
    expect(events).toEqual(snapshot);
    expect(events).toHaveLength(2);
  });
});
