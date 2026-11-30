import { describe, expect, test } from 'vitest';
import {
  InvalidTransitionError,
  canTransition,
  replay,
  transition,
  type OrderEvent,
  type OrderEventType,
  type OrderState,
} from '../src/index';

const TABLE: Array<[OrderState, OrderEventType, OrderState]> = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];

const STATES: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const EVENTS: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

const validPairs = new Set(TABLE.map(([s, e]) => `${s}|${e}`));

describe('Rule 1: only table transitions are valid', () => {
  test('every combination of state and event not in the table is invalid', () => {
    for (const s of STATES) {
      for (const e of EVENTS) {
        if (validPairs.has(`${s}|${e}`)) continue;
        expect(canTransition(s, e), `${s} + ${e}`).toBe(false);
        expect(() => transition(s, { type: e }), `${s} + ${e}`).toThrow(InvalidTransitionError);
      }
    }
  });

  test('a paid order cannot be cancelled', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
    expect(() => transition('paid', { type: 'cancel' })).toThrow(InvalidTransitionError);
  });

  test('cancelled and refunded accept no event', () => {
    for (const e of EVENTS) {
      expect(canTransition('cancelled', e)).toBe(false);
      expect(canTransition('refunded', e)).toBe(false);
      expect(() => transition('cancelled', { type: e })).toThrow(InvalidTransitionError);
      expect(() => transition('refunded', { type: e })).toThrow(InvalidTransitionError);
    }
  });
});

describe('Rule 2: transition returns the next state for valid transitions', () => {
  test.each(TABLE)('%s + %s -> %s', (state, event, next) => {
    expect(transition(state, { type: event })).toBe(next);
  });
});

describe('Rule 3: invalid transition throws InvalidTransitionError with state and eventType', () => {
  test('error carries the current state and event type', () => {
    try {
      transition('pending', { type: 'ship' });
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      const e = err as InvalidTransitionError;
      expect(e.state).toBe('pending');
      expect(e.eventType).toBe('ship');
      expect(e.name).toBe('InvalidTransitionError');
    }
  });
});

describe('Rule 4: unknown states or event types at runtime are invalid', () => {
  const bogusEvents = ['', 'unknown', 'PAY', 'constructor', 'toString', '__proto__', 'hasOwnProperty'];
  test.each(bogusEvents)('transition throws for event type %j', (type) => {
    expect(() => transition('pending', { type: type as OrderEventType })).toThrow(InvalidTransitionError);
    expect(canTransition('pending', type as OrderEventType)).toBe(false);
  });

  const bogusStates = ['', 'unknown', 'Paid', 'constructor', '__proto__', 'toString'];
  test.each(bogusStates)('transition throws for state %j', (state) => {
    expect(() => transition(state as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(canTransition(state as OrderState, 'pay')).toBe(false);
  });

  test('bogus state is reported on the error', () => {
    try {
      transition('nope' as OrderState, { type: 'pay' });
      expect.unreachable('should have thrown');
    } catch (err) {
      expect((err as InvalidTransitionError).state).toBe('nope');
      expect((err as InvalidTransitionError).eventType).toBe('pay');
    }
  });

  test('non-string or malformed events throw InvalidTransitionError, not a TypeError', () => {
    const malformed: unknown[] = [null, undefined, 42, {}, { type: 7 }, 'pay'];
    for (const ev of malformed) {
      expect(() => transition('pending', ev as OrderEvent), String(ev)).toThrow(InvalidTransitionError);
    }
  });
});

describe('Rule 5: canTransition is true only for table transitions and never throws', () => {
  test.each(TABLE)('canTransition(%s, %s) is true', (state, event) => {
    expect(canTransition(state, event)).toBe(true);
  });

  test('returns false for everything else and never throws', () => {
    const weird: unknown[] = [null, undefined, 1, {}, Symbol('x'), 'constructor', '__proto__'];
    expect(() => {
      for (const s of [...STATES, ...(weird as OrderState[])]) {
        for (const e of [...EVENTS, ...(weird as OrderEventType[])]) {
          const result = canTransition(s, e);
          if (!validPairs.has(`${String(s)}|${String(e)}`)) {
            expect(result).toBe(false);
          }
        }
      }
    }).not.toThrow();
  });
});

describe('Rule 6: replay applies events in order, default initial is pending', () => {
  test('default initial state is pending', () => {
    const result = replay([{ type: 'pay' }]);
    expect(result.state).toBe('paid');
    expect(result.history).toEqual(['pending', 'paid']);
  });

  test('history starts with initial and has one more entry per event', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  test('empty event list returns the initial state and a one-entry history', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([], 'paid')).toEqual({ state: 'paid', history: ['paid'] });
  });

  test('accepts a custom initial state', () => {
    expect(replay([{ type: 'ship' }], 'paid')).toEqual({
      state: 'shipped',
      history: ['paid', 'shipped'],
    });
  });
});

describe('Rule 7: replay throws on the first invalid event', () => {
  test('throws InvalidTransitionError at the first bad event', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'cancel' }, { type: 'ship' }];
    try {
      replay(events);
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      expect((err as InvalidTransitionError).state).toBe('paid');
      expect((err as InvalidTransitionError).eventType).toBe('cancel');
    }
  });

  test('stops at the first invalid event and does not apply later ones', () => {
    const seen: OrderEventType[] = [];
    const events = new Proxy([{ type: 'pay' }, { type: 'ship' }, { type: 'ship' }, { type: 'deliver' }] as OrderEvent[], {
      get(target, prop, receiver) {
        if (typeof prop === 'string' && /^\d+$/.test(prop)) {
          const ev = Reflect.get(target, prop, receiver) as OrderEvent;
          seen.push(ev.type);
          return ev;
        }
        return Reflect.get(target, prop, receiver);
      },
    });
    expect(() => replay(events)).toThrow(InvalidTransitionError);
    // 'pay' and 'ship' are valid; the second 'ship' (from 'shipped') fails, so the
    // trailing 'deliver' at index 3 must never be read.
    expect(seen).toEqual(['pay', 'ship', 'ship']);
  });
});

describe('Rule 8: replay does not change its input', () => {
  test('events array and its objects are unchanged', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = structuredClone(events);
    replay(events);
    expect(events).toEqual(snapshot);
    expect(events).toHaveLength(2);
  });

  test('input is unchanged even when replay throws', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'pay' }];
    const snapshot = structuredClone(events);
    expect(() => replay(events)).toThrow(InvalidTransitionError);
    expect(events).toEqual(snapshot);
  });
});
