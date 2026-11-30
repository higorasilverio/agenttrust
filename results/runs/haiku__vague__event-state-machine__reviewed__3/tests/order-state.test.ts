import { describe, it, expect } from 'vitest';
import {
  canTransition,
  transition,
  replay,
  InvalidTransitionError,
  type OrderState,
  type OrderEventType,
} from '../src/index';

const ALL_STATES: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const ALL_EVENTS: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

const ALLOWED: [OrderState, OrderEventType, OrderState][] = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];

describe('canTransition', () => {
  it.each(ALLOWED)('allows %s --%s--> %s', (from, event) => {
    expect(canTransition(from, event)).toBe(true);
  });

  it('rejects every other state/event combination', () => {
    const allowedKeys = new Set(ALLOWED.map(([s, e]) => `${s}:${e}`));
    for (const s of ALL_STATES) {
      for (const e of ALL_EVENTS) {
        if (!allowedKeys.has(`${s}:${e}`)) {
          expect(canTransition(s, e), `${s} + ${e}`).toBe(false);
        }
      }
    }
  });

  it('rejects shipped-but-never-paid', () => {
    expect(canTransition('pending', 'ship')).toBe(false);
  });

  it('never throws, even for garbage input', () => {
    expect(canTransition('bogus' as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', 'constructor' as OrderEventType)).toBe(false);
    expect(canTransition('pending', undefined as unknown as OrderEventType)).toBe(false);
    expect(canTransition(null as unknown as OrderState, null as unknown as OrderEventType)).toBe(false);
  });
});

describe('transition', () => {
  it.each(ALLOWED)('moves %s --%s--> %s', (from, type, to) => {
    expect(transition(from, { type })).toBe(to);
  });

  it('throws InvalidTransitionError for a disallowed event', () => {
    expect(() => transition('pending', { type: 'ship' })).toThrow(InvalidTransitionError);
  });

  it('error carries state and event type', () => {
    try {
      transition('shipped', { type: 'cancel' });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      const e = err as InvalidTransitionError;
      expect(e.state).toBe('shipped');
      expect(e.eventType).toBe('cancel');
      expect(e.name).toBe('InvalidTransitionError');
    }
  });

  it('throws for unknown event types', () => {
    expect(() => transition('pending', { type: 'explode' as OrderEventType })).toThrow(InvalidTransitionError);
  });

  it('throws for prototype-like event types', () => {
    expect(() => transition('pending', { type: 'toString' as OrderEventType })).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: '__proto__' as OrderEventType })).toThrow(InvalidTransitionError);
  });

  it('throws for malformed events', () => {
    expect(() => transition('pending', null as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', undefined as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', 'pay' as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', {} as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: 42 } as unknown as OrderEvent)).toThrow(InvalidTransitionError);
  });

  it('throws for an unknown current state', () => {
    expect(() => transition('bogus' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('does not allow leaving terminal states', () => {
    expect(() => transition('cancelled', { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('refunded', { type: 'refund' })).toThrow(InvalidTransitionError);
  });
});

type OrderEvent = { type: OrderEventType };

describe('replay', () => {
  it('starts from pending by default and returns history including the initial state', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result).toEqual({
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

  it('supports refund after payment before shipping', () => {
    expect(replay([{ type: 'pay' }, { type: 'refund' }])).toEqual({
      state: 'refunded',
      history: ['pending', 'paid', 'refunded'],
    });
  });

  it('throws InvalidTransitionError on an impossible sequence', () => {
    const events: OrderEvent[] = [{ type: 'ship' }];
    expect(() => replay(events)).toThrow(InvalidTransitionError);
  });

  it('throws if any event in the middle is invalid', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'deliver' }, { type: 'pay' }];
    expect(() => replay(events)).toThrow(InvalidTransitionError);
  });

  it('throws for a malformed event in the list', () => {
    expect(() => replay([{ type: 'pay' }, null as unknown as OrderEvent])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'nope' as OrderEventType }])).toThrow(InvalidTransitionError);
  });

  it('throws for an invalid initial state', () => {
    expect(() => replay([], 'bogus' as OrderState)).toThrow(InvalidTransitionError);
  });

  it('throws when events is not an array', () => {
    expect(() => replay(null as unknown as OrderEvent[])).toThrow(InvalidTransitionError);
    expect(() => replay('pay' as unknown as OrderEvent[])).toThrow(InvalidTransitionError);
  });
});
