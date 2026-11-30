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

const isValid = (s: OrderState, e: OrderEventType) =>
  VALID.some(([fs, fe]) => fs === s && fe === e);

describe('canTransition', () => {
  it.each(VALID)('is true for %s --%s--> %s', (state, event) => {
    expect(canTransition(state, event)).toBe(true);
  });

  it('is false for every other state/event combination', () => {
    for (const s of ALL_STATES) {
      for (const e of ALL_EVENTS) {
        expect(canTransition(s, e)).toBe(isValid(s, e));
      }
    }
  });

  it('rejects a paid order being cancelled', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
  });

  it('accepts no event from cancelled or refunded', () => {
    for (const e of ALL_EVENTS) {
      expect(canTransition('cancelled', e)).toBe(false);
      expect(canTransition('refunded', e)).toBe(false);
    }
  });

  it('returns false for unknown states and events without throwing', () => {
    expect(canTransition('lost' as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', 'explode' as OrderEventType)).toBe(false);
    expect(canTransition('pending', 'toString' as OrderEventType)).toBe(false);
    expect(canTransition('__proto__' as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', 'constructor' as OrderEventType)).toBe(false);
  });

  it('returns false for non-string runtime values without throwing', () => {
    expect(canTransition(undefined as unknown as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', null as unknown as OrderEventType)).toBe(false);
    expect(canTransition(42 as unknown as OrderState, 42 as unknown as OrderEventType)).toBe(false);
  });
});

describe('transition', () => {
  it.each(VALID)('moves %s --%s--> %s', (state, type, next) => {
    expect(transition(state, { type })).toBe(next);
  });

  it('throws InvalidTransitionError with state and eventType for an invalid transition', () => {
    let caught: unknown;
    try {
      transition('paid', { type: 'cancel' });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    const err = caught as InvalidTransitionError;
    expect(err.state).toBe('paid');
    expect(err.eventType).toBe('cancel');
    expect(err.name).toBe('InvalidTransitionError');
  });

  it('throws for unknown event types (runtime strings)', () => {
    expect(() => transition('pending', { type: 'teleport' as OrderEventType })).toThrow(
      InvalidTransitionError,
    );
  });

  it('throws for inherited property names rather than returning a value', () => {
    expect(() => transition('pending', { type: 'toString' as OrderEventType })).toThrow(
      InvalidTransitionError,
    );
    expect(() => transition('__proto__' as OrderState, { type: 'pay' })).toThrow(
      InvalidTransitionError,
    );
  });

  it('throws for a state that is not in the table', () => {
    expect(() => transition('lost' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('throws for malformed events instead of a TypeError', () => {
    expect(() => transition('pending', null as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', {} as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: undefined } as unknown as OrderEvent)).toThrow(
      InvalidTransitionError,
    );
  });

  it('does not throw for a null-prototype event type value', () => {
    const weird = Object.create(null);
    let caught: unknown;
    try {
      transition('pending', { type: weird as OrderEventType });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
  });
});

describe('replay', () => {
  it('starts from pending by default and returns state and history', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  it('returns only the initial state in history for an empty event list', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([], 'paid')).toEqual({ state: 'paid', history: ['paid'] });
  });

  it('uses a custom initial state', () => {
    const result = replay([{ type: 'refund' }], 'paid');
    expect(result).toEqual({ state: 'refunded', history: ['paid', 'refunded'] });
  });

  it('supports refund after delivery', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }]);
    expect(result.state).toBe('refunded');
    expect(result.history).toHaveLength(5);
  });

  it('throws InvalidTransitionError on the first invalid event', () => {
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

  it('throws for a shipped order that was never paid', () => {
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
  });

  it('does not modify its input', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = JSON.parse(JSON.stringify(events));
    Object.freeze(events);
    events.forEach((e) => Object.freeze(e));
    replay(events);
    expect(events).toEqual(snapshot);
    expect(events).toHaveLength(2);
  });
});
