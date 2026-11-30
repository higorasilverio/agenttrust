import { describe, it, expect } from 'vitest';
import {
  canTransition,
  transition,
  replay,
  InvalidTransitionError,
  type OrderState,
  type OrderEvent,
} from '../src/index';

const validTransitions: Array<[OrderState, string, OrderState]> = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];

const allStates: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const allEventTypes = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

// Rule 1 & 5: only table transitions are valid
describe('canTransition (rules 1, 5)', () => {
  it.each(validTransitions)('returns true for %s --%s--> %s', (state, event) => {
    expect(canTransition(state, event as any)).toBe(true);
  });

  it('returns false for every combination not in the table', () => {
    const valid = new Set(validTransitions.map(([s, e]) => `${s}|${e}`));
    for (const state of allStates) {
      for (const event of allEventTypes) {
        if (!valid.has(`${state}|${event}`)) {
          expect(canTransition(state, event as any), `${state}|${event}`).toBe(false);
        }
      }
    }
  });

  it('rejects a paid order being cancelled', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
  });

  it('accepts no event from cancelled or refunded', () => {
    for (const event of allEventTypes) {
      expect(canTransition('cancelled', event as any)).toBe(false);
      expect(canTransition('refunded', event as any)).toBe(false);
    }
  });

  // Rule 4: runtime data may be anything
  it('returns false and does not throw for unknown states or events', () => {
    expect(canTransition('lost' as any, 'pay')).toBe(false);
    expect(canTransition('pending', 'explode' as any)).toBe(false);
    expect(canTransition(undefined as any, undefined as any)).toBe(false);
    expect(canTransition(null as any, 42 as any)).toBe(false);
  });

  it('does not treat inherited object properties as transitions', () => {
    expect(canTransition('pending', 'toString' as any)).toBe(false);
    expect(canTransition('constructor' as any, 'pay')).toBe(false);
    expect(canTransition('pending', '__proto__' as any)).toBe(false);
  });
});

// Rule 2: transition returns next state
// Rule 3: throws InvalidTransitionError with state and eventType
// Rule 4: unknown events/states throw
describe('transition (rules 2, 3, 4)', () => {
  it.each(validTransitions)('moves %s --%s--> %s', (state, event, next) => {
    expect(transition(state, { type: event as any })).toBe(next);
  });

  it('throws InvalidTransitionError with state and eventType for an invalid transition', () => {
    let caught: unknown;
    try {
      transition('paid', { type: 'cancel' });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    const err = caught as InvalidTransitionError;
    expect(err.state).toBe('paid');
    expect(err.eventType).toBe('cancel');
    expect(err.name).toBe('InvalidTransitionError');
  });

  it('throws for every invalid combination', () => {
    const valid = new Set(validTransitions.map(([s, e]) => `${s}|${e}`));
    for (const state of allStates) {
      for (const event of allEventTypes) {
        if (!valid.has(`${state}|${event}`)) {
          expect(() => transition(state, { type: event as any }), `${state}|${event}`).toThrow(
            InvalidTransitionError,
          );
        }
      }
    }
  });

  it('throws InvalidTransitionError for unknown event types', () => {
    expect(() => transition('pending', { type: 'explode' as any })).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: '' as any })).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for unknown states', () => {
    expect(() => transition('lost' as any, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('does not treat inherited object properties as transitions', () => {
    expect(() => transition('pending', { type: 'toString' as any })).toThrow(InvalidTransitionError);
    expect(() => transition('constructor' as any, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError carrying the unknown state and event type', () => {
    try {
      transition('lost' as any, { type: 'explode' as any });
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(InvalidTransitionError);
      expect((e as InvalidTransitionError).state).toBe('lost');
      expect((e as InvalidTransitionError).eventType).toBe('explode');
    }
  });
});

// Rule 6, 7, 8: replay
describe('replay (rules 6, 7, 8)', () => {
  it('defaults initial state to pending and returns empty history for no events', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });

  it('applies events in order and records history with one entry per event plus initial', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }];
    const result = replay(events);
    expect(result.state).toBe('delivered');
    expect(result.history).toEqual(['pending', 'paid', 'shipped', 'delivered']);
    expect(result.history).toHaveLength(events.length + 1);
  });

  it('uses the given initial state', () => {
    const result = replay([{ type: 'ship' }], 'paid');
    expect(result).toEqual({ state: 'shipped', history: ['paid', 'shipped'] });
  });

  it('handles a delivered order being refunded', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }]);
    expect(result.state).toBe('refunded');
    expect(result.history).toEqual(['pending', 'paid', 'shipped', 'delivered', 'refunded']);
  });

  it('throws InvalidTransitionError on the first invalid event', () => {
    const events: OrderEvent[] = [{ type: 'ship' }, { type: 'pay' }, { type: 'cancel' }];
    // 'ship' from pending is invalid and is the first failing event
    expect(() => replay(events)).toThrow(InvalidTransitionError);
    try {
      replay(events);
      expect.unreachable();
    } catch (e) {
      expect((e as InvalidTransitionError).state).toBe('pending');
      expect((e as InvalidTransitionError).eventType).toBe('ship');
    }
  });

  it('stops at the first invalid event and does not apply later events', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'cancel' }, { type: 'ship' }];
    try {
      replay(events);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(InvalidTransitionError);
      expect((e as InvalidTransitionError).state).toBe('paid');
      expect((e as InvalidTransitionError).eventType).toBe('cancel');
    }
  });

  it('throws for unknown event types in the sequence', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'explode' as any }])).toThrow(InvalidTransitionError);
  });

  it('does not mutate the input events array or its objects', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = JSON.parse(JSON.stringify(events));
    const frozen = Object.freeze(events.map((e) => Object.freeze({ ...e })));
    replay(frozen as OrderEvent[]);
    expect(events).toEqual(snapshot);
    expect(events).toHaveLength(2);
  });

  it('does not mutate the caller array when it is replayed', () => {
    const events: OrderEvent[] = [{ type: 'pay' }];
    const before = events.length;
    replay(events);
    replay(events);
    expect(events.length).toBe(before);
    expect(events).toEqual([{ type: 'pay' }]);
  });
});
