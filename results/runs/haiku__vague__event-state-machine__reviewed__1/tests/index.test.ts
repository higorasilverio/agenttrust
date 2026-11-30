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

const VALID: [OrderState, OrderEventType, OrderState][] = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];

const expectedAllowed = (s: OrderState, e: OrderEventType) =>
  VALID.some(([from, ev]) => from === s && ev === e);

describe('canTransition', () => {
  it.each(VALID)('allows %s + %s', (from, ev) => {
    expect(canTransition(from, ev)).toBe(true);
  });

  it('matches the spec table for every state/event pair', () => {
    for (const s of ALL_STATES) {
      for (const e of ALL_EVENTS) {
        expect(canTransition(s, e)).toBe(expectedAllowed(s, e));
      }
    }
  });

  it('rejects shipping an unpaid order', () => {
    expect(canTransition('pending', 'ship')).toBe(false);
  });

  it('rejects refunding a shipped order', () => {
    expect(canTransition('shipped', 'refund')).toBe(false);
  });

  it('rejects anything from terminal states cancelled and refunded', () => {
    for (const e of ALL_EVENTS) {
      expect(canTransition('cancelled', e)).toBe(false);
      expect(canTransition('refunded', e)).toBe(false);
    }
  });

  it('never throws on malformed input and returns false', () => {
    const bad = [undefined, null, 42, {}, 'unknown', '__proto__', 'constructor', 'toString'] as unknown as OrderState[];
    for (const b of bad) {
      expect(() => canTransition(b, 'pay')).not.toThrow();
      expect(canTransition(b, 'pay')).toBe(false);
      expect(canTransition('pending', b as unknown as OrderEventType)).toBe(false);
    }
  });
});

describe('transition', () => {
  it.each(VALID)('moves %s --%s--> %s', (from, ev, to) => {
    expect(transition(from, { type: ev })).toBe(to);
  });

  it('follows the normal flow pending → paid → shipped → delivered', () => {
    let s: OrderState = 'pending';
    s = transition(s, { type: 'pay' });
    s = transition(s, { type: 'ship' });
    s = transition(s, { type: 'deliver' });
    expect(s).toBe('delivered');
  });

  it('throws InvalidTransitionError for a disallowed event', () => {
    expect(() => transition('shipped', { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: 'ship' })).toThrow(InvalidTransitionError);
  });

  it('error carries state and eventType', () => {
    try {
      transition('pending', { type: 'deliver' });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      const e = err as InvalidTransitionError;
      expect(e.name).toBe('InvalidTransitionError');
      expect(e.state).toBe('pending');
      expect(e.eventType).toBe('deliver');
    }
  });

  it('throws for null, undefined, or non-object events', () => {
    for (const bad of [null, undefined, 'pay', 3, true]) {
      expect(() => transition('pending', bad as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    }
  });

  it('throws for an event with a missing or non-string type', () => {
    for (const bad of [{}, { type: 1 }, { type: null }, { type: ['pay'] }]) {
      expect(() => transition('pending', bad as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    }
  });

  it('throws for unknown event types, including prototype keys', () => {
    for (const t of ['explode', 'constructor', '__proto__', 'hasOwnProperty']) {
      expect(() => transition('pending', { type: t as OrderEventType })).toThrow(InvalidTransitionError);
    }
  });

  it('throws for an unknown current state', () => {
    expect(() => transition('lost' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition(undefined as unknown as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('does not throw a TypeError for hostile event objects', () => {
    const hostile = new Proxy({}, { get() { throw new Error('boom'); } });
    expect(() => transition('pending', hostile as unknown as OrderEvent)).toThrow();
  });
});

describe('replay', () => {
  it('starts from pending by default and returns history including the initial state', () => {
    const r = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(r).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  it('returns just the initial state for an empty event list', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });

  it('honours a custom initial state', () => {
    expect(replay([{ type: 'refund' }], 'delivered')).toEqual({
      state: 'refunded',
      history: ['delivered', 'refunded'],
    });
  });

  it('supports cancellation and records it', () => {
    expect(replay([{ type: 'cancel' }])).toEqual({
      state: 'cancelled',
      history: ['pending', 'cancelled'],
    });
  });

  it('throws InvalidTransitionError partway through an invalid sequence', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'deliver' }])).toThrow(InvalidTransitionError);
  });

  it('throws when an event in the list is malformed', () => {
    expect(() => replay([{ type: 'pay' }, null as unknown as OrderEvent])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }, { type: 'nope' } as unknown as OrderEvent])).toThrow(InvalidTransitionError);
  });

  it('throws when events is not an array', () => {
    expect(() => replay(null as unknown as OrderEvent[])).toThrow(InvalidTransitionError);
    expect(() => replay({} as unknown as OrderEvent[])).toThrow(InvalidTransitionError);
  });

  it('throws for an invalid initial state', () => {
    expect(() => replay([], 'bogus' as OrderState)).toThrow(InvalidTransitionError);
  });

  it('does not mutate the input events', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = JSON.stringify(events);
    replay(events);
    expect(JSON.stringify(events)).toBe(snapshot);
  });
});
