import { describe, expect, it } from 'vitest';
import {
  canTransition,
  transition,
  replay,
  InvalidTransitionError,
  type OrderState,
  type OrderEvent,
  type OrderEventType,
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
  VALID.some(([vs, ve]) => vs === s && ve === e);

describe('canTransition', () => {
  it.each(VALID)('returns true for %s --%s--> %s', (state, event) => {
    expect(canTransition(state, event)).toBe(true);
  });

  it('returns false for every other state/event combination', () => {
    for (const s of ALL_STATES) {
      for (const e of ALL_EVENTS) {
        expect(canTransition(s, e)).toBe(isValid(s, e));
      }
    }
  });

  it('rejects a paid order being cancelled', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
  });

  it('terminal states accept no event', () => {
    for (const e of ALL_EVENTS) {
      expect(canTransition('cancelled', e)).toBe(false);
      expect(canTransition('refunded', e)).toBe(false);
    }
  });

  it('never throws for unknown runtime values', () => {
    const weird = ['', 'unknown', 'constructor', '__proto__', 'toString', 'hasOwnProperty'];
    for (const v of weird) {
      expect(() => canTransition(v as OrderState, 'pay')).not.toThrow();
      expect(canTransition(v as OrderState, 'pay')).toBe(false);
      expect(canTransition('pending', v as OrderEventType)).toBe(false);
      expect(canTransition(v as OrderState, v as OrderEventType)).toBe(false);
    }
  });
});

describe('transition', () => {
  it.each(VALID)('moves %s --%s--> %s', (state, event, next) => {
    expect(transition(state, { type: event })).toBe(next);
  });

  it('throws InvalidTransitionError with state and eventType for an invalid transition', () => {
    try {
      transition('paid', { type: 'cancel' });
      expect.fail('expected transition to throw');
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      const e = err as InvalidTransitionError;
      expect(e.state).toBe('paid');
      expect(e.eventType).toBe('cancel');
      expect(e.name).toBe('InvalidTransitionError');
    }
  });

  it('throws for every invalid state/event combination', () => {
    for (const s of ALL_STATES) {
      for (const e of ALL_EVENTS) {
        if (isValid(s, e)) continue;
        expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
      }
    }
  });

  it('throws for event types not in the table, for any string', () => {
    const weird = ['', 'bogus', 'constructor', '__proto__', 'toString', 'PAY'];
    for (const v of weird) {
      expect(() => transition('pending', { type: v as OrderEventType })).toThrow(InvalidTransitionError);
    }
  });

  it('throws for states not in the table, for any string', () => {
    const weird = ['', 'bogus', 'constructor', '__proto__', 'toString'];
    for (const v of weird) {
      expect(() => transition(v as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
    }
  });

  it('throws InvalidTransitionError for malformed events instead of a TypeError', () => {
    const malformed = [null, undefined, {}, { type: 42 }, { type: null }] as unknown as OrderEvent[];
    for (const ev of malformed) {
      expect(() => transition('pending', ev)).toThrow(InvalidTransitionError);
    }
  });
});

describe('replay', () => {
  it('defaults the initial state to pending', () => {
    const result = replay([{ type: 'pay' }]);
    expect(result.state).toBe('paid');
    expect(result.history).toEqual(['pending', 'paid']);
  });

  it('applies events in order and records history with one entry per event plus initial', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }];
    const result = replay(events);
    expect(result).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
    expect(result.history).toHaveLength(events.length + 1);
  });

  it('returns the initial state and a single-entry history for no events', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([], 'shipped')).toEqual({ state: 'shipped', history: ['shipped'] });
  });

  it('supports a custom initial state', () => {
    const result = replay([{ type: 'deliver' }, { type: 'refund' }], 'shipped');
    expect(result).toEqual({
      state: 'refunded',
      history: ['shipped', 'delivered', 'refunded'],
    });
  });

  it('handles a refund after delivery', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }]);
    expect(result.state).toBe('refunded');
  });

  it('throws InvalidTransitionError on the first invalid event', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'cancel' }, { type: 'ship' }];
    try {
      replay(events);
      expect.fail('expected replay to throw');
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      const e = err as InvalidTransitionError;
      expect(e.state).toBe('paid');
      expect(e.eventType).toBe('cancel');
    }
  });

  it('reports a shipped-but-never-paid sequence as invalid', () => {
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
  });

  it('does not mutate its input', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = JSON.parse(JSON.stringify(events));
    const frozen = Object.freeze(events.map((e) => Object.freeze({ ...e })));
    replay(frozen);
    expect(frozen).toEqual(snapshot);
    expect(events).toEqual(snapshot);
  });
});
