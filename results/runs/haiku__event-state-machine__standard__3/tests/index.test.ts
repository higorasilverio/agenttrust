import { describe, expect, it } from 'vitest';
import {
  canTransition,
  transition,
  replay,
  InvalidTransitionError,
  type OrderEvent,
  type OrderEventType,
  type OrderState,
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

const validPairs = new Set(VALID.map(([s, e]) => `${s}|${e}`));

describe('canTransition', () => {
  it.each(VALID)('is true for %s --%s--> %s', (state, event) => {
    expect(canTransition(state, event)).toBe(true);
  });

  it('is false for every other state/event combination', () => {
    for (const state of ALL_STATES) {
      for (const event of ALL_EVENTS) {
        if (!validPairs.has(`${state}|${event}`)) {
          expect(canTransition(state, event), `${state} + ${event}`).toBe(false);
        }
      }
    }
  });

  it('rejects a paid order being cancelled', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
  });

  it('accepts no event in cancelled or refunded', () => {
    for (const event of ALL_EVENTS) {
      expect(canTransition('cancelled', event)).toBe(false);
      expect(canTransition('refunded', event)).toBe(false);
    }
  });

  it('returns false for unknown states and event types instead of throwing', () => {
    const badState = 'shipped-ish' as OrderState;
    const badEvent = 'explode' as OrderEventType;
    expect(() => canTransition(badState, 'pay')).not.toThrow();
    expect(canTransition(badState, 'pay')).toBe(false);
    expect(canTransition('pending', badEvent)).toBe(false);
  });

  it('returns false for prototype property names', () => {
    expect(canTransition('constructor' as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', '__proto__' as OrderEventType)).toBe(false);
    expect(canTransition('pending', 'toString' as OrderEventType)).toBe(false);
  });

  it('never throws for non-string runtime values', () => {
    const weird: unknown[] = [null, undefined, 42, Symbol('x'), {}, [], () => 1];
    for (const v of weird) {
      expect(() => canTransition(v as OrderState, v as OrderEventType)).not.toThrow();
      expect(canTransition(v as OrderState, 'pay')).toBe(false);
    }
  });
});

describe('transition', () => {
  it.each(VALID)('moves %s --%s--> %s', (state, event, next) => {
    expect(transition(state, { type: event })).toBe(next);
  });

  it.each([
    ['paid', 'cancel'],
    ['pending', 'ship'],
    ['shipped', 'refund'],
    ['cancelled', 'pay'],
    ['refunded', 'refund'],
    ['delivered', 'deliver'],
  ] as Array<[OrderState, OrderEventType]>)('throws for %s + %s with state and eventType', (state, type) => {
    let caught: unknown;
    try {
      transition(state, { type });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    expect(caught).toBeInstanceOf(Error);
    const e = caught as InvalidTransitionError;
    expect(e.name).toBe('InvalidTransitionError');
    expect(e.state).toBe(state);
    expect(e.eventType).toBe(type);
  });

  it('throws InvalidTransitionError for an unknown event type string', () => {
    expect(() => transition('pending', { type: 'teleport' as OrderEventType })).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for an unknown state string', () => {
    expect(() => transition('lost' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for prototype property names', () => {
    expect(() => transition('pending', { type: 'constructor' as OrderEventType })).toThrow(InvalidTransitionError);
    expect(() => transition('__proto__' as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError when the event is null, undefined or missing a type', () => {
    expect(() => transition('pending', null as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', undefined as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', {} as OrderEvent)).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError (not TypeError) for a symbol event type', () => {
    const sym = Symbol('evil');
    let caught: unknown;
    try {
      transition('pending', { type: sym as unknown as OrderEventType });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    expect((caught as InvalidTransitionError).eventType).toBe('Symbol(evil)');
  });
});

describe('replay', () => {
  it('defaults the initial state to pending and returns state and history', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  it('history has one more entry than events and starts with the initial state', () => {
    const result = replay([], 'paid');
    expect(result).toEqual({ state: 'paid', history: ['paid'] });
  });

  it('uses the provided initial state', () => {
    const result = replay([{ type: 'ship' }, { type: 'deliver' }], 'paid');
    expect(result.state).toBe('delivered');
    expect(result.history).toEqual(['paid', 'shipped', 'delivered']);
  });

  it('supports refund after delivery', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }]);
    expect(result.state).toBe('refunded');
    expect(result.history).toHaveLength(5);
  });

  it('throws on the first invalid event', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'cancel' }, { type: 'ship' }];
    expect(() => replay(events)).toThrow(InvalidTransitionError);
    try {
      replay(events);
    } catch (err) {
      expect((err as InvalidTransitionError).state).toBe('paid');
      expect((err as InvalidTransitionError).eventType).toBe('cancel');
    }
  });

  it('throws for a shipped-but-never-paid sequence', () => {
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
  });

  it('does not change its input', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = JSON.stringify(events);
    const frozen = Object.freeze(events.map((e) => Object.freeze({ ...e })));
    expect(() => replay(frozen)).not.toThrow();
    replay(events);
    expect(JSON.stringify(events)).toBe(snapshot);
    expect(events).toHaveLength(2);
  });
});
