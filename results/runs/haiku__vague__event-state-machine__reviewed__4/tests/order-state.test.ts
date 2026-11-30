import { describe, it, expect } from 'vitest';
import {
  canTransition,
  transition,
  replay,
  InvalidTransitionError,
  type OrderState,
  type OrderEventType,
} from '../src/index';

const ev = (type: unknown) => ({ type }) as { type: OrderEventType };

describe('transition', () => {
  it.each([
    ['pending', 'pay', 'paid'],
    ['paid', 'ship', 'shipped'],
    ['shipped', 'deliver', 'delivered'],
    ['pending', 'cancel', 'cancelled'],
    ['paid', 'refund', 'refunded'],
    ['delivered', 'refund', 'refunded'],
  ] as const)('%s + %s -> %s', (from, type, to) => {
    expect(transition(from, ev(type))).toBe(to);
  });

  it.each([
    ['pending', 'ship'],
    ['pending', 'deliver'],
    ['pending', 'refund'],
    ['paid', 'pay'],
    ['paid', 'deliver'],
    ['paid', 'cancel'],
    ['shipped', 'refund'],
    ['shipped', 'cancel'],
    ['shipped', 'pay'],
    ['delivered', 'cancel'],
    ['delivered', 'ship'],
    ['cancelled', 'pay'],
    ['cancelled', 'refund'],
    ['refunded', 'refund'],
    ['refunded', 'cancel'],
  ] as const)('rejects %s + %s', (from, type) => {
    expect(() => transition(from, ev(type))).toThrow(InvalidTransitionError);
  });

  it('never allows shipped-but-never-paid', () => {
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
  });

  it('rejects untrusted event shapes', () => {
    expect(() => transition('pending', null as never)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', undefined as never)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', 'pay' as never)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', ev(undefined))).toThrow(InvalidTransitionError);
    expect(() => transition('pending', ev(42))).toThrow(InvalidTransitionError);
    expect(() => transition('pending', ev('constructor'))).toThrow(InvalidTransitionError);
    expect(() => transition('pending', ev('__proto__'))).toThrow(InvalidTransitionError);
    expect(() => transition('pending', ev('toString'))).toThrow(InvalidTransitionError);
  });

  it('rejects unknown current states', () => {
    expect(() => transition('bogus' as OrderState, ev('pay'))).toThrow(InvalidTransitionError);
    expect(() => transition('constructor' as OrderState, ev('pay'))).toThrow(InvalidTransitionError);
    expect(() => transition(undefined as never, ev('pay'))).toThrow(InvalidTransitionError);
  });

  it('error carries state and eventType', () => {
    try {
      transition('shipped', ev('refund'));
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(InvalidTransitionError);
      const err = e as InvalidTransitionError;
      expect(err.name).toBe('InvalidTransitionError');
      expect(err.state).toBe('shipped');
      expect(err.eventType).toBe('refund');
    }
  });

  it('does not throw a different error type for weird input', () => {
    const hostile = Object.create(null);
    expect(() => transition('pending', hostile)).toThrow(InvalidTransitionError);
    expect(() => transition(Symbol('x') as never, ev('pay'))).toThrow(InvalidTransitionError);
  });
});

describe('canTransition', () => {
  it('returns true for allowed moves', () => {
    expect(canTransition('pending', 'pay')).toBe(true);
    expect(canTransition('paid', 'refund')).toBe(true);
    expect(canTransition('delivered', 'refund')).toBe(true);
  });

  it('returns false for disallowed moves', () => {
    expect(canTransition('shipped', 'refund')).toBe(false);
    expect(canTransition('cancelled', 'pay')).toBe(false);
  });

  it('never throws, even for garbage input', () => {
    const inputs: unknown[] = [undefined, null, 1, {}, Symbol('s'), 'constructor', '__proto__', 'toString'];
    for (const a of inputs) {
      for (const b of inputs) {
        expect(() => canTransition(a as OrderState, b as OrderEventType)).not.toThrow();
        expect(canTransition(a as OrderState, b as OrderEventType)).toBe(false);
      }
    }
  });
});

describe('replay', () => {
  it('runs the normal flow from pending by default', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  it('returns only the initial state for an empty list', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });

  it('honours a custom initial state', () => {
    expect(replay([{ type: 'refund' }], 'delivered')).toEqual({
      state: 'refunded',
      history: ['delivered', 'refunded'],
    });
  });

  it('supports refund after payment', () => {
    expect(replay([{ type: 'pay' }, { type: 'refund' }])).toEqual({
      state: 'refunded',
      history: ['pending', 'paid', 'refunded'],
    });
  });

  it('throws on the first invalid event', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
  });

  it('throws when events is not an array', () => {
    expect(() => replay(null as never)).toThrow(InvalidTransitionError);
    expect(() => replay({ length: 0 } as never)).toThrow(InvalidTransitionError);
  });

  it('throws on sparse or non-object entries', () => {
    expect(() => replay([undefined] as never)).toThrow(InvalidTransitionError);
    expect(() => replay([null] as never)).toThrow(InvalidTransitionError);
    expect(() => replay(new Array(2) as never)).toThrow(InvalidTransitionError);
  });

  it('throws on an unknown initial state', () => {
    expect(() => replay([], 'bogus' as OrderState)).toThrow(InvalidTransitionError);
    expect(() => replay([], undefined as never)).not.toThrow(); // undefined falls back to default
    expect(() => replay([], null as never)).toThrow(InvalidTransitionError);
  });

  it('does not mutate the input array', () => {
    const events = [{ type: 'pay' as const }];
    replay(events);
    expect(events).toEqual([{ type: 'pay' }]);
  });
});
