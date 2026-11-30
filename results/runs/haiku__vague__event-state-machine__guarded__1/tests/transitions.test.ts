import { describe, expect, test } from 'vitest';
import {
  InvalidTransitionError,
  canTransition,
  transition,
  type OrderEventType,
  type OrderState,
} from '../src/index';

const ALL_STATES: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const ALL_EVENTS: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

// The complete allowed set, straight from SPEC.md.
const ALLOWED: ReadonlyArray<[OrderState, OrderEventType, OrderState]> = [
  ['pending', 'pay', 'paid'],
  ['paid', 'ship', 'shipped'],
  ['shipped', 'deliver', 'delivered'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'refund', 'refunded'],
  ['delivered', 'refund', 'refunded'],
];

const isAllowed = (s: OrderState, e: OrderEventType) => ALLOWED.some(([from, ev]) => from === s && ev === e);

describe('SPEC: normal flow', () => {
  test('pending -> paid -> shipped -> delivered', () => {
    expect(transition('pending', { type: 'pay' })).toBe('paid');
    expect(transition('paid', { type: 'ship' })).toBe('shipped');
    expect(transition('shipped', { type: 'deliver' })).toBe('delivered');
  });
});

describe('SPEC: cancel and refund rules', () => {
  test('a pending order can be cancelled', () => {
    expect(transition('pending', { type: 'cancel' })).toBe('cancelled');
  });

  test('a paid but not shipped order can be refunded', () => {
    expect(transition('paid', { type: 'refund' })).toBe('refunded');
  });

  test('a delivered order can be refunded', () => {
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
  });

  test('a shipped order cannot be refunded', () => {
    expect(() => transition('shipped', { type: 'refund' })).toThrow(InvalidTransitionError);
    expect(canTransition('shipped', 'refund')).toBe(false);
  });

  test('a paid order cannot be cancelled', () => {
    expect(() => transition('paid', { type: 'cancel' })).toThrow(InvalidTransitionError);
  });

  test('cancelled and refunded are terminal', () => {
    for (const terminal of ['cancelled', 'refunded'] as const) {
      for (const ev of ALL_EVENTS) {
        expect(canTransition(terminal, ev)).toBe(false);
      }
    }
  });
});

describe('SPEC: nothing else is allowed', () => {
  test.each(ALL_STATES.flatMap((s) => ALL_EVENTS.map((e) => [s, e] as const)))(
    'state %s + event %s matches the allowed list',
    (state, event) => {
      if (isAllowed(state, event)) {
        const expected = ALLOWED.find(([f, ev]) => f === state && ev === event)![2];
        expect(canTransition(state, event)).toBe(true);
        expect(transition(state, { type: event })).toBe(expected);
      } else {
        expect(canTransition(state, event)).toBe(false);
        expect(() => transition(state, { type: event })).toThrow(InvalidTransitionError);
      }
    },
  );
});

describe('SPEC: untrusted events throw InvalidTransitionError', () => {
  test.each([
    ['unknown event type', { type: 'explode' }],
    ['empty event type', { type: '' }],
    ['prototype key as type', { type: 'toString' }],
    ['__proto__ as type', { type: '__proto__' }],
    ['constructor as type', { type: 'constructor' }],
    ['missing type', {}],
    ['numeric type', { type: 1 }],
    ['null type', { type: null }],
    ['undefined type', { type: undefined }],
    ['null event', null],
    ['undefined event', undefined],
    ['string event', 'pay'],
    ['number event', 42],
  ])('%s', (_label, event) => {
    expect(() => transition('pending', event as any)).toThrow(InvalidTransitionError);
  });

  test('an unknown current state throws', () => {
    expect(() => transition('bogus' as any, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('toString' as any, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition(undefined as any, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  test('a getter on event.type that throws becomes InvalidTransitionError', () => {
    const hostile = {
      get type(): string {
        throw new Error('boom');
      },
    };
    expect(() => transition('pending', hostile as any)).toThrow(InvalidTransitionError);
  });

  test('error carries state and eventType fields', () => {
    try {
      transition('pending', { type: 'ship' });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      expect(err).toBeInstanceOf(Error);
      const e = err as InvalidTransitionError;
      expect(e.name).toBe('InvalidTransitionError');
      expect(e.state).toBe('pending');
      expect(e.eventType).toBe('ship');
      expect(e.message).toBe('Cannot apply "ship" to an order in state "pending"');
    }
  });
});

describe('SPEC: canTransition never throws', () => {
  test.each([
    ['unknown state and event', 'nope', 'nope'],
    ['prototype key as state', 'toString', 'pay'],
    ['prototype key as event', 'pending', 'toString'],
    ['__proto__ as event', 'pending', '__proto__'],
    ['undefined state', undefined, 'pay'],
    ['undefined event', 'pending', undefined],
    ['null event', 'pending', null],
    ['numeric event', 'pending', 7],
    ['object event', 'pending', {}],
  ])('%s returns false', (_label, state, event) => {
    expect(() => canTransition(state as any, event as any)).not.toThrow();
    expect(canTransition(state as any, event as any)).toBe(false);
  });
});
