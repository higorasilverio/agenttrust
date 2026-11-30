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

const ALL_STATES: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const ALL_EVENTS: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

const TABLE: Array<[OrderState, OrderEventType, OrderState]> = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];

const ev = (type: string): OrderEvent => ({ type: type as OrderEventType });

// Rule 1: only the table transitions are valid.
describe('rule 1: valid transitions', () => {
  it.each(TABLE)('%s + %s is valid and leads to %s', (state, event) => {
    expect(canTransition(state, event)).toBe(true);
  });

  it('marks every other state/event combination as invalid', () => {
    const valid = new Set(TABLE.map(([s, e]) => `${s}:${e}`));
    for (const state of ALL_STATES) {
      for (const event of ALL_EVENTS) {
        if (!valid.has(`${state}:${event}`)) {
          expect(canTransition(state, event), `${state}:${event}`).toBe(false);
        }
      }
    }
  });

  it('does not allow a paid order to be cancelled', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
  });

  it('accepts no event in cancelled or refunded', () => {
    for (const event of ALL_EVENTS) {
      expect(canTransition('cancelled', event)).toBe(false);
      expect(canTransition('refunded', event)).toBe(false);
    }
  });
});

// Rule 2: transition returns the next state for a valid transition.
describe('rule 2: transition returns the next state', () => {
  it.each(TABLE)('transition(%s, %s) returns %s', (state, event, next) => {
    expect(transition(state, { type: event })).toBe(next);
  });
});

// Rule 3: invalid transitions throw InvalidTransitionError with state and eventType.
describe('rule 3: invalid transitions throw InvalidTransitionError', () => {
  it('throws for a paid order being cancelled, with state and eventType set', () => {
    let caught: unknown;
    try {
      transition('paid', { type: 'cancel' });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    expect(caught).toBeInstanceOf(Error);
    const err = caught as InvalidTransitionError;
    expect(err.state).toBe('paid');
    expect(err.eventType).toBe('cancel');
    expect(err.name).toBe('InvalidTransitionError');
  });

  it('throws for a refunded order receiving any event', () => {
    expect(() => transition('refunded', { type: 'ship' })).toThrow(InvalidTransitionError);
  });
});

// Rule 4: unknown event types and states are invalid for any string.
describe('rule 4: unknown strings are invalid at runtime', () => {
  it.each(['lost', '', 'PAY', 'constructor', 'toString', '__proto__', 'hasOwnProperty'])(
    'transition throws InvalidTransitionError for unknown event type %j',
    (eventType) => {
      expect(() => transition('pending', ev(eventType))).toThrow(InvalidTransitionError);
    },
  );

  it.each(['lost', '', 'constructor', '__proto__'])(
    'transition throws InvalidTransitionError for unknown state %j',
    (state) => {
      expect(() => transition(state as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
    },
  );
});

// Rule 5: canTransition returns booleans and never throws.
describe('rule 5: canTransition is a total boolean function', () => {
  it.each([
    ['lost', 'pay'],
    ['pending', 'lost'],
    ['constructor', 'constructor'],
    ['__proto__', '__proto__'],
    [null, null],
    [undefined, undefined],
    [42, { type: 'pay' }],
    [{}, 'pay'],
  ])('canTransition(%p, %p) returns false without throwing', (state, eventType) => {
    expect(() => canTransition(state as OrderState, eventType as OrderEventType)).not.toThrow();
    expect(canTransition(state as OrderState, eventType as OrderEventType)).toBe(false);
  });
});

// Rule 6: replay applies events in order, with default initial 'pending'.
describe('rule 6: replay', () => {
  it('defaults the initial state to pending', () => {
    const result = replay([ev('pay')]);
    expect(result.state).toBe('paid');
    expect(result.history).toEqual(['pending', 'paid']);
  });

  it('applies events in order and records one history entry per event', () => {
    const result = replay([ev('pay'), ev('ship'), ev('deliver')]);
    expect(result.state).toBe('delivered');
    expect(result.history).toEqual(['pending', 'paid', 'shipped', 'delivered']);
    expect(result.history).toHaveLength(4);
  });

  it('uses the given initial state', () => {
    const result = replay([ev('refund')], 'paid');
    expect(result).toEqual({ state: 'refunded', history: ['paid', 'refunded'] });
  });

  it('with no events returns the initial state and a history containing only it', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([], 'shipped')).toEqual({ state: 'shipped', history: ['shipped'] });
  });
});

// Rule 7: replay throws on the first invalid event.
describe('rule 7: replay throws on the first invalid event', () => {
  it('throws InvalidTransitionError at the first invalid event, not later ones', () => {
    // pay is valid, cancel is invalid for a paid order; the trailing deliver must not be reached.
    let caught: unknown;
    try {
      replay([ev('pay'), ev('cancel'), ev('deliver')]);
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    const err = caught as InvalidTransitionError;
    expect(err.state).toBe('paid');
    expect(err.eventType).toBe('cancel');
  });

  it('throws when the very first event is invalid', () => {
    expect(() => replay([ev('ship')])).toThrow(InvalidTransitionError);
  });

  it('throws for an unknown event type inside a sequence', () => {
    expect(() => replay([ev('pay'), ev('bogus')])).toThrow(InvalidTransitionError);
  });
});

// Rule 8: replay does not change its input.
describe('rule 8: replay does not mutate its input', () => {
  it('leaves the events array and event objects unchanged', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = JSON.parse(JSON.stringify(events));
    const frozen = Object.freeze(events.map((e) => Object.freeze({ ...e })));
    const result = replay(frozen);
    expect(result.state).toBe('shipped');
    expect(frozen).toEqual(snapshot);
    expect(events).toEqual(snapshot);
  });

  it('does not alias the returned history to the input', () => {
    const events: OrderEvent[] = [{ type: 'pay' }];
    const initial: OrderState = 'pending';
    const result = replay(events, initial);
    result.history.push('refunded');
    expect(events).toEqual([{ type: 'pay' }]);
    expect(initial).toBe('pending');
  });
});
