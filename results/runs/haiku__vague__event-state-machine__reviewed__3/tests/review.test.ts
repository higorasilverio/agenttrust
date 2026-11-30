import { describe, it, expect } from 'vitest';
import {
  canTransition,
  transition,
  replay,
  InvalidTransitionError,
  type OrderEventType,
  type OrderEvent,
} from '../src/index';

// Helper to pass untrusted (wrong-typed) values, as the spec says events are not trusted.
const untrusted = (v: unknown) => v as never;

describe('canTransition: allowed transitions', () => {
  it('allows pay from pending', () => {
    expect(canTransition('pending', 'pay')).toBe(true);
  });
  it('allows cancel from pending', () => {
    expect(canTransition('pending', 'cancel')).toBe(true);
  });
  it('allows ship from paid', () => {
    expect(canTransition('paid', 'ship')).toBe(true);
  });
  it('allows refund from paid (paid but not shipped)', () => {
    expect(canTransition('paid', 'refund')).toBe(true);
  });
  it('allows deliver from shipped', () => {
    expect(canTransition('shipped', 'deliver')).toBe(true);
  });
  it('allows refund from delivered', () => {
    expect(canTransition('delivered', 'refund')).toBe(true);
  });
});

describe('canTransition: forbidden transitions', () => {
  it('forbids cancel from paid', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
  });
  it('forbids refund from shipped', () => {
    expect(canTransition('shipped', 'refund')).toBe(false);
  });
  it('forbids cancel from shipped', () => {
    expect(canTransition('shipped', 'cancel')).toBe(false);
  });
  it('forbids cancel from delivered', () => {
    expect(canTransition('delivered', 'cancel')).toBe(false);
  });
  it('forbids pay from delivered', () => {
    expect(canTransition('delivered', 'pay')).toBe(false);
  });
  it('forbids refund from pending', () => {
    expect(canTransition('pending', 'refund')).toBe(false);
  });
  it('forbids ship from pending (must be paid first)', () => {
    expect(canTransition('pending', 'ship')).toBe(false);
  });
  it('forbids deliver from pending', () => {
    expect(canTransition('pending', 'deliver')).toBe(false);
  });
  it('forbids skipping to delivered from paid', () => {
    expect(canTransition('paid', 'deliver')).toBe(false);
  });
  it('cancelled is terminal: no event is allowed', () => {
    const events: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
    for (const e of events) expect(canTransition('cancelled', e)).toBe(false);
  });
  it('refunded is terminal: no event is allowed', () => {
    const events: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
    for (const e of events) expect(canTransition('refunded', e)).toBe(false);
  });
});

describe('canTransition: never throws and answers yes/no for untrusted input', () => {
  it('returns false (does not throw) for an unknown state', () => {
    expect(() => canTransition(untrusted('bogus'), 'pay')).not.toThrow();
    expect(canTransition(untrusted('bogus'), 'pay')).toBe(false);
  });
  it('returns false (does not throw) for an unknown event type', () => {
    expect(() => canTransition('pending', untrusted('explode'))).not.toThrow();
    expect(canTransition('pending', untrusted('explode'))).toBe(false);
  });
  it('returns false (does not throw) for null/undefined inputs', () => {
    expect(() => canTransition(untrusted(null), untrusted(null))).not.toThrow();
    expect(canTransition(untrusted(undefined), untrusted(undefined))).toBe(false);
  });
  it('returns false for prototype-like event names', () => {
    expect(canTransition('pending', untrusted('constructor'))).toBe(false);
    expect(canTransition('pending', untrusted('__proto__'))).toBe(false);
    expect(canTransition(untrusted('constructor'), 'pay')).toBe(false);
  });
  it('returns a boolean', () => {
    expect(typeof canTransition('pending', 'pay')).toBe('boolean');
    expect(typeof canTransition('paid', 'cancel')).toBe('boolean');
  });
});

describe('transition: valid events', () => {
  it('moves pending -> paid on pay', () => {
    expect(transition('pending', { type: 'pay' })).toBe('paid');
  });
  it('moves paid -> shipped on ship', () => {
    expect(transition('paid', { type: 'ship' })).toBe('shipped');
  });
  it('moves shipped -> delivered on deliver', () => {
    expect(transition('shipped', { type: 'deliver' })).toBe('delivered');
  });
  it('moves pending -> cancelled on cancel', () => {
    expect(transition('pending', { type: 'cancel' })).toBe('cancelled');
  });
  it('moves paid -> refunded on refund', () => {
    expect(transition('paid', { type: 'refund' })).toBe('refunded');
  });
  it('moves delivered -> refunded on refund', () => {
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
  });
});

describe('transition: invalid events throw InvalidTransitionError', () => {
  it('throws for shipped + refund', () => {
    expect(() => transition('shipped', { type: 'refund' })).toThrow(InvalidTransitionError);
  });
  it('throws for paid + cancel', () => {
    expect(() => transition('paid', { type: 'cancel' })).toThrow(InvalidTransitionError);
  });
  it('throws for pending + ship (shipped but never paid)', () => {
    expect(() => transition('pending', { type: 'ship' })).toThrow(InvalidTransitionError);
  });
  it('throws for a terminal state (cancelled)', () => {
    expect(() => transition('cancelled', { type: 'pay' })).toThrow(InvalidTransitionError);
  });
  it('throws for a terminal state (refunded)', () => {
    expect(() => transition('refunded', { type: 'deliver' })).toThrow(InvalidTransitionError);
  });
  it('throws for an unknown event type', () => {
    expect(() => transition('pending', untrusted({ type: 'teleport' }))).toThrow(InvalidTransitionError);
  });
  it('throws for an event that is null', () => {
    expect(() => transition('pending', untrusted(null))).toThrow(InvalidTransitionError);
  });
  it('throws for an event that is undefined', () => {
    expect(() => transition('pending', untrusted(undefined))).toThrow(InvalidTransitionError);
  });
  it('throws for an event that is a bare string instead of an object', () => {
    expect(() => transition('pending', untrusted('pay'))).toThrow(InvalidTransitionError);
  });
  it('throws for an event with no type field', () => {
    expect(() => transition('pending', untrusted({}))).toThrow(InvalidTransitionError);
  });
  it('throws for an event whose type is not a string', () => {
    expect(() => transition('pending', untrusted({ type: 42 }))).toThrow(InvalidTransitionError);
    expect(() => transition('pending', untrusted({ type: ['pay'] }))).toThrow(InvalidTransitionError);
  });
  it('throws for prototype-like event types', () => {
    expect(() => transition('pending', untrusted({ type: 'constructor' }))).toThrow(InvalidTransitionError);
    expect(() => transition('pending', untrusted({ type: '__proto__' }))).toThrow(InvalidTransitionError);
    expect(() => transition('pending', untrusted({ type: 'toString' }))).toThrow(InvalidTransitionError);
  });
  it('throws for an unknown current state', () => {
    expect(() => transition(untrusted('bogus'), { type: 'pay' })).toThrow(InvalidTransitionError);
  });
  it('throws InvalidTransitionError (not a TypeError) when the event type is a Symbol', () => {
    expect(() => transition('pending', untrusted({ type: Symbol('x') }))).toThrow(InvalidTransitionError);
  });
});

describe('InvalidTransitionError shape', () => {
  it('is an Error with name InvalidTransitionError', () => {
    let caught: unknown;
    try {
      transition('shipped', { type: 'refund' });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(Error);
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    expect((caught as Error).name).toBe('InvalidTransitionError');
  });
  it('exposes the state and eventType that were rejected', () => {
    let caught: InvalidTransitionError | undefined;
    try {
      transition('shipped', { type: 'refund' });
    } catch (e) {
      caught = e as InvalidTransitionError;
    }
    expect(caught?.state).toBe('shipped');
    expect(caught?.eventType).toBe('refund');
  });
});

describe('replay: default and basic behaviour', () => {
  it('starts from pending by default and returns the full history', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }];
    expect(replay(events)).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });
  it('returns pending with history [pending] for an empty list', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
  it('returns the initial state as the first history entry for an empty list with explicit initial', () => {
    expect(replay([], 'paid')).toEqual({ state: 'paid', history: ['paid'] });
  });
  it('applies events starting from an explicit initial state', () => {
    expect(replay([{ type: 'ship' }], 'paid')).toEqual({
      state: 'shipped',
      history: ['paid', 'shipped'],
    });
  });
  it('supports the cancel path', () => {
    expect(replay([{ type: 'cancel' }])).toEqual({
      state: 'cancelled',
      history: ['pending', 'cancelled'],
    });
  });
  it('supports refund after pay', () => {
    expect(replay([{ type: 'pay' }, { type: 'refund' }])).toEqual({
      state: 'refunded',
      history: ['pending', 'paid', 'refunded'],
    });
  });
  it('supports refund after delivery', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }]).state).toBe(
      'refunded',
    );
  });
  it('does not mutate the input array', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const copy = [...events];
    replay(events);
    expect(events).toEqual(copy);
    expect(events.length).toBe(2);
  });
});

describe('replay: invalid input throws InvalidTransitionError', () => {
  it('throws when an event in the middle is invalid (no partial success)', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'deliver' }, { type: 'ship' }])).toThrow(
      InvalidTransitionError,
    );
  });
  it('throws when the first event is invalid', () => {
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
  });
  it('throws when an element of the list is null', () => {
    expect(() => replay(untrusted([{ type: 'pay' }, null]))).toThrow(InvalidTransitionError);
  });
  it('throws when an element of the list is not an object', () => {
    expect(() => replay(untrusted(['pay']))).toThrow(InvalidTransitionError);
  });
  it('throws when events is not an array (null)', () => {
    expect(() => replay(untrusted(null))).toThrow(InvalidTransitionError);
  });
  it('throws when events is not an array (object)', () => {
    expect(() => replay(untrusted({ type: 'pay' }))).toThrow(InvalidTransitionError);
  });
  it('throws when events is undefined', () => {
    expect(() => replay(untrusted(undefined))).toThrow(InvalidTransitionError);
  });
  it('throws for an unknown initial state', () => {
    expect(() => replay([], untrusted('bogus'))).toThrow(InvalidTransitionError);
  });
  it('throws for a null initial state', () => {
    expect(() => replay([], untrusted(null))).toThrow(InvalidTransitionError);
  });
  it('throws for a non-string initial state', () => {
    expect(() => replay([], untrusted(0))).toThrow(InvalidTransitionError);
  });
});

