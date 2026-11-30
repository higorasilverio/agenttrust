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

const VALID: [OrderState, OrderEventType, OrderState][] = [
  ['pending', 'pay', 'paid'],
  ['paid', 'ship', 'shipped'],
  ['shipped', 'deliver', 'delivered'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'refund', 'refunded'],
  ['delivered', 'refund', 'refunded'],
];

describe('canTransition', () => {
  it.each(VALID)('allows %s --%s--> %s', (from, ev) => {
    expect(canTransition(from, ev)).toBe(true);
  });

  it('rejects every other state/event combination', () => {
    const allowed = new Set(VALID.map(([s, e]) => `${s}|${e}`));
    for (const s of ALL_STATES) {
      for (const e of ALL_EVENTS) {
        expect(canTransition(s, e), `${s}|${e}`).toBe(allowed.has(`${s}|${e}`));
      }
    }
  });

  it('forbids shipping an unpaid order (the reported bug)', () => {
    expect(canTransition('pending', 'ship')).toBe(false);
  });

  it('does not allow refunding a shipped or pending order', () => {
    expect(canTransition('shipped', 'refund')).toBe(false);
    expect(canTransition('pending', 'refund')).toBe(false);
  });

  it('never throws, and returns false for unknown input', () => {
    expect(canTransition('bogus' as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', 'explode' as OrderEventType)).toBe(false);
    expect(canTransition('pending', 'toString' as OrderEventType)).toBe(false);
    expect(canTransition('pending', '__proto__' as OrderEventType)).toBe(false);
    expect(canTransition(undefined as unknown as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', null as unknown as OrderEventType)).toBe(false);
  });
});

describe('transition', () => {
  it.each(VALID)('moves %s --%s--> %s', (from, ev, to) => {
    expect(transition(from, { type: ev })).toBe(to);
  });

  it('ignores extra properties on the event', () => {
    expect(transition('pending', { type: 'pay', extra: 1 } as never)).toBe('paid');
  });

  it('throws InvalidTransitionError for disallowed transitions', () => {
    expect(() => transition('pending', { type: 'ship' })).toThrow(InvalidTransitionError);
    expect(() => transition('cancelled', { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('refunded', { type: 'refund' })).toThrow(InvalidTransitionError);
  });

  it('exposes state and eventType on the error', () => {
    try {
      transition('pending', { type: 'ship' });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      const e = err as InvalidTransitionError;
      expect(e.name).toBe('InvalidTransitionError');
      expect(e.state).toBe('pending');
      expect(e.eventType).toBe('ship');
      expect(e.message).toBe('Cannot apply "ship" to an order in state "pending"');
    }
  });

  it('throws InvalidTransitionError for untrusted event shapes', () => {
    const bad: unknown[] = [
      null,
      undefined,
      42,
      'pay',
      {},
      { type: 'explode' },
      { type: 42 },
      { type: null },
      { type: Symbol('x') },
      { type: { toString: () => 'pay' } },
    ];
    for (const ev of bad) {
      expect(() => transition('pending', ev as never), String(typeof ev)).toThrow(InvalidTransitionError);
    }
  });

  it('throws InvalidTransitionError for unknown states', () => {
    expect(() => transition('bogus' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition(undefined as unknown as OrderState, { type: 'pay' })).toThrow(
      InvalidTransitionError,
    );
    expect(() => transition(Symbol('s') as unknown as OrderState, { type: 'pay' })).toThrow(
      InvalidTransitionError,
    );
  });

  it('does not treat prototype keys as event types', () => {
    expect(() => transition('pending', { type: 'constructor' } as never)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: '__proto__' } as never)).toThrow(InvalidTransitionError);
  });
});

describe('replay', () => {
  it('starts from pending by default and returns full history', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  it('returns only the initial state for an empty event list', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([], 'paid')).toEqual({ state: 'paid', history: ['paid'] });
  });

  it('honours a custom initial state', () => {
    expect(replay([{ type: 'ship' }, { type: 'deliver' }], 'paid')).toEqual({
      state: 'delivered',
      history: ['paid', 'shipped', 'delivered'],
    });
  });

  it('supports refund after payment and after delivery', () => {
    expect(replay([{ type: 'pay' }, { type: 'refund' }]).state).toBe('refunded');
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }]).state).toBe(
      'refunded',
    );
  });

  it('throws for an impossible sequence such as shipping an unpaid order', () => {
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
  });

  it('throws if any event in the middle is invalid', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'pay' }, { type: 'ship' }])).toThrow(
      InvalidTransitionError,
    );
  });

  it('throws InvalidTransitionError for invalid events in the list', () => {
    expect(() => replay([{ type: 'pay' }, null as never])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'nope' } as never])).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for an invalid initial state', () => {
    expect(() => replay([], 'bogus' as OrderState)).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError when events is not an array', () => {
    expect(() => replay(null as never)).toThrow(InvalidTransitionError);
    expect(() => replay({ length: 0 } as never)).toThrow(InvalidTransitionError);
  });
});
