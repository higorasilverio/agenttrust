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

const isValidPair = (s: OrderState, e: OrderEventType) =>
  VALID.some(([vs, ve]) => vs === s && ve === e);

// Rule 1: only table transitions are valid
describe('rule 1: only table transitions are valid', () => {
  it('a paid order cannot be cancelled', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
  });

  it('cancelled accepts no event', () => {
    for (const e of ALL_EVENTS) expect(canTransition('cancelled', e)).toBe(false);
  });

  it('refunded accepts no event', () => {
    for (const e of ALL_EVENTS) expect(canTransition('refunded', e)).toBe(false);
  });
});

// Rule 2: transition returns the next state for a valid transition
describe('rule 2: transition returns the next state', () => {
  it.each(VALID)('%s + %s -> %s', (state, type, next) => {
    expect(transition(state, { type })).toBe(next);
  });
});

// Rule 3: invalid transition throws InvalidTransitionError with state and eventType
describe('rule 3: invalid transition throws InvalidTransitionError', () => {
  it('throws InvalidTransitionError with state and eventType', () => {
    let caught: unknown;
    try {
      transition('paid', { type: 'cancel' });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    const e = caught as InvalidTransitionError;
    expect(e.state).toBe('paid');
    expect(e.eventType).toBe('cancel');
  });

  it('throws for every invalid pair', () => {
    for (const s of ALL_STATES) {
      for (const e of ALL_EVENTS) {
        if (isValidPair(s, e)) continue;
        expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
      }
    }
  });
});

// Rule 4: any unknown state or event string is invalid at runtime
describe('rule 4: unknown states and events are invalid', () => {
  it('throws InvalidTransitionError for an unknown event type', () => {
    expect(() => transition('pending', { type: 'explode' as OrderEventType })).toThrow(
      InvalidTransitionError,
    );
  });

  it('throws InvalidTransitionError for an unknown state', () => {
    expect(() => transition('lost' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('throws for an empty-string event and state', () => {
    expect(() => transition('' as OrderState, { type: '' as OrderEventType })).toThrow(
      InvalidTransitionError,
    );
  });

  it('throws for prototype-like names', () => {
    expect(() => transition('pending', { type: 'constructor' as OrderEventType })).toThrow(
      InvalidTransitionError,
    );
    expect(() => transition('__proto__' as OrderState, { type: 'pay' })).toThrow(
      InvalidTransitionError,
    );
  });
});

// Rule 5: canTransition true only for table entries, false otherwise, never throws
describe('rule 5: canTransition', () => {
  it('returns true for every table entry', () => {
    for (const [s, e] of VALID) expect(canTransition(s, e)).toBe(true);
  });

  it('returns false for every other combination', () => {
    for (const s of ALL_STATES) {
      for (const e of ALL_EVENTS) {
        expect(canTransition(s, e)).toBe(isValidPair(s, e));
      }
    }
  });

  it('never throws, even for unknown strings', () => {
    expect(canTransition('lost' as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', 'explode' as OrderEventType)).toBe(false);
    expect(canTransition('constructor' as OrderState, 'toString' as OrderEventType)).toBe(false);
    expect(canTransition(undefined as unknown as OrderState, undefined as unknown as OrderEventType)).toBe(false);
  });
});

// Rule 6: replay applies events in order, default initial 'pending', returns { state, history }
describe('rule 6: replay', () => {
  it('defaults initial to pending and applies events in order', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }];
    const result = replay(events);
    expect(result.state).toBe('delivered');
    expect(result.history).toEqual(['pending', 'paid', 'shipped', 'delivered']);
  });

  it('history has one more entry than events, starting with initial', () => {
    const result = replay([], 'paid');
    expect(result.state).toBe('paid');
    expect(result.history).toEqual(['paid']);
  });

  it('uses the given initial state', () => {
    const result = replay([{ type: 'refund' }], 'paid');
    expect(result.state).toBe('refunded');
    expect(result.history).toEqual(['paid', 'refunded']);
  });

  it('empty events with default initial returns pending', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
});

// Rule 7: replay throws InvalidTransitionError on the first invalid event
describe('rule 7: replay throws on the first invalid event', () => {
  it('throws InvalidTransitionError for an invalid event in the middle', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'cancel' }, { type: 'ship' }];
    let caught: unknown;
    try {
      replay(events);
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    const e = caught as InvalidTransitionError;
    expect(e.state).toBe('paid');
    expect(e.eventType).toBe('cancel');
  });

  it('stops at the first invalid event and does not process later ones', () => {
    const seen: string[] = [];
    const events = new Proxy([{ type: 'ship' }, { type: 'pay' }] as OrderEvent[], {
      get(target, prop, receiver) {
        if (typeof prop === 'string' && /^\d+$/.test(prop)) seen.push(prop);
        return Reflect.get(target, prop, receiver);
      },
    });
    expect(() => replay(events)).toThrow(InvalidTransitionError);
    expect(seen).toEqual(['0']);
  });
});

// Rule 8: replay does not change its input
describe('rule 8: replay does not mutate input', () => {
  it('leaves the events array and its objects unchanged', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = JSON.parse(JSON.stringify(events));
    replay(events);
    expect(events).toEqual(snapshot);
    expect(events.length).toBe(2);
  });

  it('does not mutate the returned history into the input', () => {
    const events: OrderEvent[] = [{ type: 'pay' }];
    const result = replay(events);
    result.history.push('shipped');
    expect(events).toEqual([{ type: 'pay' }]);
  });
});
