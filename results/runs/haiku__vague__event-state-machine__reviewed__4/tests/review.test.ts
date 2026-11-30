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

// Requirements taken from SPEC.md ("Ticket: orders in impossible states").

const ALL_STATES: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const ALL_EVENTS: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

// Exactly the moves the ticket allows. Everything else must be rejected.
const ALLOWED: Array<[OrderState, OrderEventType, OrderState]> = [
  ['pending', 'pay', 'paid'],
  ['paid', 'ship', 'shipped'],
  ['shipped', 'deliver', 'delivered'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'refund', 'refunded'],
  ['delivered', 'refund', 'refunded'],
];

const allowedKeys = new Set(ALLOWED.map(([s, e]) => `${s}|${e}`));
const FORBIDDEN: Array<[OrderState, OrderEventType]> = [];
for (const s of ALL_STATES) {
  for (const e of ALL_EVENTS) {
    if (!allowedKeys.has(`${s}|${e}`)) FORBIDDEN.push([s, e]);
  }
}

describe('normal flow', () => {
  it('pending -> paid on pay', () => {
    expect(transition('pending', { type: 'pay' })).toBe('paid');
  });
  it('paid -> shipped on ship', () => {
    expect(transition('paid', { type: 'ship' })).toBe('shipped');
  });
  it('shipped -> delivered on deliver', () => {
    expect(transition('shipped', { type: 'deliver' })).toBe('delivered');
  });
});

describe('cancel and refund', () => {
  it('pending can be cancelled', () => {
    expect(transition('pending', { type: 'cancel' })).toBe('cancelled');
  });
  it('paid but not shipped can be refunded', () => {
    expect(transition('paid', { type: 'refund' })).toBe('refunded');
  });
  it('delivered can be refunded', () => {
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
  });
});

describe('canTransition agrees with the allowed list', () => {
  it.each(ALLOWED)('allows %s + %s', (from, event) => {
    expect(canTransition(from, event)).toBe(true);
  });
  it.each(FORBIDDEN)('forbids %s + %s', (from, event) => {
    expect(canTransition(from, event)).toBe(false);
  });
});

describe('transition rejects every forbidden move', () => {
  it.each(FORBIDDEN)('throws InvalidTransitionError for %s + %s', (from, event) => {
    expect(() => transition(from, { type: event })).toThrow(InvalidTransitionError);
  });
});

describe('specific forbidden moves the ticket calls out', () => {
  it('cannot ship a pending order (shipped but never paid)', () => {
    expect(() => transition('pending', { type: 'ship' })).toThrow(InvalidTransitionError);
  });
  it('cannot cancel a paid order', () => {
    expect(() => transition('paid', { type: 'cancel' })).toThrow(InvalidTransitionError);
  });
  it('cannot refund a shipped order', () => {
    expect(() => transition('shipped', { type: 'refund' })).toThrow(InvalidTransitionError);
  });
  it('cannot cancel a delivered order', () => {
    expect(() => transition('delivered', { type: 'cancel' })).toThrow(InvalidTransitionError);
  });
  it('cannot leave cancelled', () => {
    for (const e of ALL_EVENTS) {
      expect(canTransition('cancelled', e)).toBe(false);
    }
  });
  it('cannot leave refunded', () => {
    for (const e of ALL_EVENTS) {
      expect(canTransition('refunded', e)).toBe(false);
    }
  });
});

describe('untrusted event input in transition', () => {
  it('rejects an unknown event type', () => {
    expect(() => transition('pending', { type: 'explode' as OrderEventType })).toThrow(InvalidTransitionError);
  });
  it('rejects a case variant of a valid event type', () => {
    expect(() => transition('pending', { type: 'PAY' as OrderEventType })).toThrow(InvalidTransitionError);
  });
  it('rejects an event with no type', () => {
    expect(() => transition('pending', {} as OrderEvent)).toThrow(InvalidTransitionError);
  });
  it('rejects a prototype key "constructor" as event type', () => {
    expect(() => transition('pending', { type: 'constructor' as OrderEventType })).toThrow(InvalidTransitionError);
  });
  it('rejects a prototype key "__proto__" as event type', () => {
    expect(() => transition('pending', { type: '__proto__' as OrderEventType })).toThrow(InvalidTransitionError);
  });
  it('rejects a prototype key "toString" as event type', () => {
    expect(() => transition('pending', { type: 'toString' as OrderEventType })).toThrow(InvalidTransitionError);
  });
  it('rejects null as the event', () => {
    expect(() => transition('pending', null as unknown as OrderEvent)).toThrow(InvalidTransitionError);
  });
  it('rejects undefined as the event', () => {
    expect(() => transition('pending', undefined as unknown as OrderEvent)).toThrow(InvalidTransitionError);
  });
  it('rejects a string used as the event', () => {
    expect(() => transition('pending', 'pay' as unknown as OrderEvent)).toThrow(InvalidTransitionError);
  });
  it('rejects a numeric event type', () => {
    expect(() => transition('pending', { type: 1 as unknown as OrderEventType })).toThrow(InvalidTransitionError);
  });
  it('rejects an unknown current state', () => {
    expect(() => transition('lost' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
  it('rejects a prototype key as current state', () => {
    expect(() => transition('constructor' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
  it('wraps a throwing getter on event.type in InvalidTransitionError', () => {
    const evil = {
      get type(): never {
        throw new Error('boom');
      },
    } as unknown as OrderEvent;
    expect(() => transition('pending', evil)).toThrow(InvalidTransitionError);
  });
});

describe('canTransition never throws and returns false for junk', () => {
  it('returns false for an unknown state', () => {
    expect(canTransition('lost' as OrderState, 'pay')).toBe(false);
  });
  it('returns false for an unknown event type', () => {
    expect(canTransition('pending', 'explode' as OrderEventType)).toBe(false);
  });
  it('returns false for prototype keys', () => {
    expect(canTransition('constructor' as OrderState, 'constructor' as OrderEventType)).toBe(false);
    expect(canTransition('pending', '__proto__' as OrderEventType)).toBe(false);
    expect(canTransition('pending', 'toString' as OrderEventType)).toBe(false);
  });
  it('returns false for null and undefined', () => {
    expect(canTransition(null as unknown as OrderState, undefined as unknown as OrderEventType)).toBe(false);
  });
  it('returns false for a non-string state', () => {
    expect(canTransition(42 as unknown as OrderState, 'pay')).toBe(false);
  });
});

describe('replay', () => {
  it('starts from pending by default', () => {
    expect(replay([{ type: 'pay' }]).history[0]).toBe('pending');
  });
  it('returns the final state of a full valid flow', () => {
    const r = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(r.state).toBe('delivered');
  });
  it('returns history including the initial state and one entry per event', () => {
    const r = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(r.history).toEqual(['pending', 'paid', 'shipped', 'delivered']);
  });
  it('returns the initial state with a one-entry history for an empty event list', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
  it('honours a custom initial state', () => {
    const r = replay([{ type: 'refund' }], 'delivered');
    expect(r).toEqual({ state: 'refunded', history: ['delivered', 'refunded'] });
  });
  it('throws when an event in the middle is invalid', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'refund' }, { type: 'ship' }])).toThrow(InvalidTransitionError);
  });
  it('throws when shipping a pending order via replay', () => {
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
  });
  it('throws when an event is null', () => {
    expect(() => replay([null as unknown as OrderEvent])).toThrow(InvalidTransitionError);
  });
  it('throws when events is not an array', () => {
    expect(() => replay('pay' as unknown as OrderEvent[])).toThrow(InvalidTransitionError);
  });
  it('throws when events is undefined', () => {
    expect(() => replay(undefined as unknown as OrderEvent[])).toThrow(InvalidTransitionError);
  });
  it('throws for an unknown initial state', () => {
    expect(() => replay([], 'lost' as OrderState)).toThrow(InvalidTransitionError);
  });
  it('throws for a prototype key as initial state', () => {
    expect(() => replay([], '__proto__' as OrderState)).toThrow(InvalidTransitionError);
  });
  it('does not mutate the input events array', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const copy = JSON.parse(JSON.stringify(events));
    replay(events);
    expect(events).toEqual(copy);
  });
});

describe('InvalidTransitionError shape', () => {
  it('is an Error with name InvalidTransitionError', () => {
    const err = new InvalidTransitionError('shipped', 'refund');
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('InvalidTransitionError');
  });
  it('exposes state and eventType', () => {
    const err = new InvalidTransitionError('shipped', 'refund');
    expect(err.state).toBe('shipped');
    expect(err.eventType).toBe('refund');
  });
  it('thrown error from transition carries state and eventType', () => {
    try {
      transition('shipped', { type: 'refund' });
      expect.fail('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(InvalidTransitionError);
      expect((e as InvalidTransitionError).state).toBe('shipped');
      expect((e as InvalidTransitionError).eventType).toBe('refund');
    }
  });
});
