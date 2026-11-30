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

// Rule 1 + table: the complete set of valid transitions.
const VALID: Array<[OrderState, OrderEventType, OrderState]> = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];

const STATES: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const EVENTS: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

const isValid = (s: string, e: string) =>
  VALID.some(([vs, ve]) => vs === s && ve === e);

describe('Rule 1: only table transitions are valid', () => {
  it('a paid order cannot be cancelled', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
  });

  it('cancelled accepts no event', () => {
    for (const e of EVENTS) expect(canTransition('cancelled', e)).toBe(false);
  });

  it('refunded accepts no event', () => {
    for (const e of EVENTS) expect(canTransition('refunded', e)).toBe(false);
  });
});

describe('Rule 2: transition returns the next state for valid transitions', () => {
  it.each(VALID)('%s + %s -> %s', (state, type, next) => {
    expect(transition(state, { type })).toBe(next);
  });
});

describe('Rule 3: transition throws InvalidTransitionError for invalid transitions', () => {
  it('throws with state and eventType set', () => {
    let caught: unknown;
    try {
      transition('paid', { type: 'cancel' });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    expect((caught as InvalidTransitionError).state).toBe('paid');
    expect((caught as InvalidTransitionError).eventType).toBe('cancel');
  });

  it('throws for every invalid state/event pair', () => {
    for (const s of STATES) {
      for (const e of EVENTS) {
        if (isValid(s, e)) continue;
        expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
      }
    }
  });
});

describe('Rule 4: unknown event types and states are invalid at runtime', () => {
  it('throws for an unknown event type', () => {
    expect(() => transition('pending', { type: 'explode' as OrderEventType })).toThrow(
      InvalidTransitionError,
    );
  });

  it('throws for an unknown state', () => {
    expect(() => transition('lost' as OrderState, { type: 'pay' })).toThrow(
      InvalidTransitionError,
    );
  });

  it('throws for inherited-looking names that are not in the table', () => {
    for (const bad of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) {
      expect(() => transition('pending', { type: bad as OrderEventType })).toThrow(
        InvalidTransitionError,
      );
      expect(() => transition(bad as OrderState, { type: 'pay' })).toThrow(
        InvalidTransitionError,
      );
    }
  });
});

describe('Rule 5: canTransition reports validity and never throws', () => {
  it.each(VALID)('%s + %s is true', (state, type) => {
    expect(canTransition(state, type)).toBe(true);
  });

  it('is false for every other state/event pair', () => {
    for (const s of STATES) {
      for (const e of EVENTS) {
        expect(canTransition(s, e)).toBe(isValid(s, e));
      }
    }
  });

  it('returns false instead of throwing for unknown inputs', () => {
    expect(canTransition('nope' as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', 'nope' as OrderEventType)).toBe(false);
    expect(canTransition('pending', 'toString' as OrderEventType)).toBe(false);
    expect(canTransition('__proto__' as OrderState, 'pay')).toBe(false);
  });
});

describe('Rule 6: replay applies events in order and builds history', () => {
  it('defaults initial to pending', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }]);
    expect(result.state).toBe('shipped');
    expect(result.history).toEqual(['pending', 'paid', 'shipped']);
  });

  it('history has one entry per event plus the initial state', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }];
    const result = replay(events);
    expect(result.history).toHaveLength(events.length + 1);
    expect(result.history[0]).toBe('pending');
    expect(result.state).toBe('delivered');
  });

  it('uses the given initial state', () => {
    const result = replay([{ type: 'refund' }], 'paid');
    expect(result).toEqual({ state: 'refunded', history: ['paid', 'refunded'] });
  });

  it('empty events return the initial state with a single-entry history', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([], 'shipped')).toEqual({ state: 'shipped', history: ['shipped'] });
  });

  it('supports a refund after delivery', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }]);
    expect(result.state).toBe('refunded');
    expect(result.history).toEqual(['pending', 'paid', 'shipped', 'delivered', 'refunded']);
  });
});

describe('Rule 7: replay throws on the first invalid event', () => {
  it('throws InvalidTransitionError for an impossible sequence', () => {
    // shipped but never paid: ship from pending is invalid
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
  });

  it('reports the state and event of the first invalid event', () => {
    let caught: unknown;
    try {
      replay([{ type: 'pay' }, { type: 'cancel' }, { type: 'ship' }]);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    expect((caught as InvalidTransitionError).state).toBe('paid');
    expect((caught as InvalidTransitionError).eventType).toBe('cancel');
  });

  it('throws for an unknown event type inside a sequence', () => {
    expect(() =>
      replay([{ type: 'pay' }, { type: 'bogus' as OrderEventType }]),
    ).toThrow(InvalidTransitionError);
  });
});

describe('Rule 8: replay does not mutate its input', () => {
  it('leaves the events array and its objects unchanged', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = JSON.parse(JSON.stringify(events));
    const frozenLength = events.length;
    replay(events);
    expect(events).toEqual(snapshot);
    expect(events.length).toBe(frozenLength);
  });

  it('does not freeze or alter the input array identity', () => {
    const events: OrderEvent[] = [{ type: 'pay' }];
    replay(events);
    expect(Object.isFrozen(events)).toBe(false);
    expect(events[0]).toEqual({ type: 'pay' });
  });
});
