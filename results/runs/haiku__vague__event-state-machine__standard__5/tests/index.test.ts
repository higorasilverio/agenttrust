import { describe, it, expect } from 'vitest';
import {
  canTransition,
  transition,
  replay,
  InvalidTransitionError,
  type OrderState,
  type OrderEventType,
} from '../src/index';

const STATES: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const EVENTS: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

const ALLOWED: Array<[OrderState, OrderEventType, OrderState]> = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];

const isAllowed = (s: OrderState, e: OrderEventType) =>
  ALLOWED.some(([from, ev]) => from === s && ev === e);

describe('canTransition', () => {
  it.each(ALLOWED)('allows %s + %s', (state, event) => {
    expect(canTransition(state, event)).toBe(true);
  });

  it('rejects every other state/event pair', () => {
    for (const s of STATES) {
      for (const e of EVENTS) {
        if (!isAllowed(s, e)) {
          expect(canTransition(s, e), `${s} + ${e}`).toBe(false);
        }
      }
    }
  });

  it('rejects shipped-but-never-paid', () => {
    expect(canTransition('pending', 'ship')).toBe(false);
  });

  it('never throws, even for invalid input', () => {
    const bad: unknown[] = [undefined, null, 42, {}, 'constructor', '__proto__', 'toString', 'PAY', ''];
    for (const v of bad) {
      expect(() => canTransition(v as OrderState, 'pay')).not.toThrow();
      expect(() => canTransition('pending', v as OrderEventType)).not.toThrow();
      expect(canTransition(v as OrderState, 'pay')).toBe(false);
      expect(canTransition('pending', v as OrderEventType)).toBe(false);
    }
  });
});

describe('transition', () => {
  it.each(ALLOWED)('moves %s --%s--> %s', (from, ev, to) => {
    expect(transition(from, { type: ev })).toBe(to);
  });

  it('follows the normal flow pending → paid → shipped → delivered', () => {
    let s: OrderState = 'pending';
    s = transition(s, { type: 'pay' });
    s = transition(s, { type: 'ship' });
    s = transition(s, { type: 'deliver' });
    expect(s).toBe('delivered');
  });

  it.each(
    STATES.flatMap((s) => EVENTS.filter((e) => !isAllowed(s, e)).map((e) => [s, e] as const)),
  )('throws InvalidTransitionError for %s + %s', (state, eventType) => {
    expect(() => transition(state, { type: eventType })).toThrow(InvalidTransitionError);
  });

  it('throws for terminal states', () => {
    for (const e of EVENTS) {
      expect(() => transition('cancelled', { type: e })).toThrow(InvalidTransitionError);
      expect(() => transition('refunded', { type: e })).toThrow(InvalidTransitionError);
    }
  });

  it('exposes state and eventType on the error', () => {
    try {
      transition('shipped', { type: 'cancel' });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      const e = err as InvalidTransitionError;
      expect(e.name).toBe('InvalidTransitionError');
      expect(e.state).toBe('shipped');
      expect(e.eventType).toBe('cancel');
    }
  });

  it('throws InvalidTransitionError for malformed events', () => {
    const badEvents: unknown[] = [
      null,
      undefined,
      'pay',
      42,
      {},
      { type: 'PAY' },
      { type: 'constructor' },
      { type: '__proto__' },
      { type: 7 },
      { type: null },
    ];
    for (const ev of badEvents) {
      expect(() => transition('pending', ev as never), JSON.stringify(ev)).toThrow(
        InvalidTransitionError,
      );
    }
  });

  it('throws InvalidTransitionError for an invalid current state', () => {
    expect(() => transition('bogus' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition(undefined as never, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('constructor' as OrderState, { type: 'pay' })).toThrow(
      InvalidTransitionError,
    );
  });

  it('does not throw a non-InvalidTransitionError for symbol inputs', () => {
    const sym = Symbol('x');
    expect(() => transition(sym as never, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: sym } as never)).toThrow(InvalidTransitionError);
  });
});

describe('replay', () => {
  it('starts from pending by default and records history', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  it('returns the initial state alone for an empty event list', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });

  it('honours a custom initial state', () => {
    expect(replay([{ type: 'refund' }], 'delivered')).toEqual({
      state: 'refunded',
      history: ['delivered', 'refunded'],
    });
  });

  it('records a refund from paid', () => {
    expect(replay([{ type: 'pay' }, { type: 'refund' }])).toEqual({
      state: 'refunded',
      history: ['pending', 'paid', 'refunded'],
    });
  });

  it('throws on the first invalid event, even mid-list', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'deliver' }])).toThrow(InvalidTransitionError);
  });

  it('throws for an invalid initial state', () => {
    expect(() => replay([], 'nope' as OrderState)).toThrow(InvalidTransitionError);
  });

  it('throws for a non-array events value', () => {
    expect(() => replay(null as never)).toThrow(InvalidTransitionError);
    expect(() => replay({ type: 'pay' } as never)).toThrow(InvalidTransitionError);
  });

  it('throws for a malformed event inside the list', () => {
    expect(() => replay([{ type: 'pay' }, null as never])).toThrow(InvalidTransitionError);
  });
});
