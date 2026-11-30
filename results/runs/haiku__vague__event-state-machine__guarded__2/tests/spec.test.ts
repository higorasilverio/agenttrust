import { describe, expect, test } from 'vitest';
import {
  InvalidTransitionError,
  canTransition,
  replay,
  transition,
  type OrderEvent,
  type OrderState,
} from '../src/index';

// SPEC: normal flow pending → paid → shipped → delivered
describe('SPEC: normal flow', () => {
  test('pending → paid via pay', () => {
    expect(transition('pending', { type: 'pay' })).toBe('paid');
  });
  test('paid → shipped via ship', () => {
    expect(transition('paid', { type: 'ship' })).toBe('shipped');
  });
  test('shipped → delivered via deliver', () => {
    expect(transition('shipped', { type: 'deliver' })).toBe('delivered');
  });
});

// SPEC: a pending order can be cancelled
describe('SPEC: cancellation', () => {
  test('pending → cancelled via cancel', () => {
    expect(transition('pending', { type: 'cancel' })).toBe('cancelled');
  });
  test('paid order cannot be cancelled', () => {
    expect(() => transition('paid', { type: 'cancel' })).toThrow(InvalidTransitionError);
  });
  test('shipped order cannot be cancelled', () => {
    expect(() => transition('shipped', { type: 'cancel' })).toThrow(InvalidTransitionError);
  });
});

// SPEC: paid-but-not-shipped or delivered orders can be refunded
describe('SPEC: refunds', () => {
  test('paid (not shipped) → refunded via refund', () => {
    expect(transition('paid', { type: 'refund' })).toBe('refunded');
  });
  test('delivered → refunded via refund', () => {
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
  });
  test('shipped order cannot be refunded', () => {
    expect(() => transition('shipped', { type: 'refund' })).toThrow(InvalidTransitionError);
  });
  test('pending order cannot be refunded', () => {
    expect(() => transition('pending', { type: 'refund' })).toThrow(InvalidTransitionError);
  });
});

// SPEC: nothing else is allowed (impossible states)
describe('SPEC: everything else is forbidden', () => {
  test('pending cannot be shipped or delivered', () => {
    expect(() => transition('pending', { type: 'ship' })).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: 'deliver' })).toThrow(InvalidTransitionError);
  });
  test('paid cannot be paid again or delivered', () => {
    expect(() => transition('paid', { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('paid', { type: 'deliver' })).toThrow(InvalidTransitionError);
  });
  test('shipped cannot be paid or shipped again', () => {
    expect(() => transition('shipped', { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('shipped', { type: 'ship' })).toThrow(InvalidTransitionError);
  });
  test('delivered cannot be delivered again, cancelled or shipped', () => {
    expect(() => transition('delivered', { type: 'deliver' })).toThrow(InvalidTransitionError);
    expect(() => transition('delivered', { type: 'cancel' })).toThrow(InvalidTransitionError);
    expect(() => transition('delivered', { type: 'ship' })).toThrow(InvalidTransitionError);
  });
  test('terminal states (cancelled, refunded) accept no events', () => {
    const events: OrderEvent[] = [
      { type: 'pay' },
      { type: 'ship' },
      { type: 'deliver' },
      { type: 'cancel' },
      { type: 'refund' },
    ];
    for (const state of ['cancelled', 'refunded'] as const) {
      for (const event of events) {
        expect(() => transition(state, event)).toThrow(InvalidTransitionError);
      }
    }
  });
});

// SPEC: events come from an untrusted queue; invalid data must throw InvalidTransitionError
describe('SPEC: untrusted input is rejected with InvalidTransitionError', () => {
  test('unknown event type throws', () => {
    expect(() => transition('pending', { type: 'explode' } as unknown as OrderEvent)).toThrow(
      InvalidTransitionError,
    );
  });
  test('prototype property names are not treated as events', () => {
    expect(() => transition('pending', { type: 'constructor' } as unknown as OrderEvent)).toThrow(
      InvalidTransitionError,
    );
    expect(() => transition('pending', { type: '__proto__' } as unknown as OrderEvent)).toThrow(
      InvalidTransitionError,
    );
  });
  test('unknown state throws', () => {
    expect(() => transition('lost' as unknown as OrderState, { type: 'pay' })).toThrow(
      InvalidTransitionError,
    );
  });
  test('prototype property names are not treated as states', () => {
    expect(() => transition('constructor' as unknown as OrderState, { type: 'pay' })).toThrow(
      InvalidTransitionError,
    );
  });
  test('null, undefined, non-object or missing-type events throw', () => {
    expect(() => transition('pending', null as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', undefined as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', 'pay' as unknown as OrderEvent)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', {} as unknown as OrderEvent)).toThrow(InvalidTransitionError);
  });
  test('error carries the state and event type', () => {
    try {
      transition('shipped', { type: 'cancel' });
      throw new Error('expected throw');
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      const e = err as InvalidTransitionError;
      expect(e.state).toBe('shipped');
      expect(e.eventType).toBe('cancel');
      expect(e.name).toBe('InvalidTransitionError');
    }
  });
});

// SPEC: canTransition answers yes/no and never throws
describe('SPEC: canTransition', () => {
  test('returns true for every allowed transition', () => {
    expect(canTransition('pending', 'pay')).toBe(true);
    expect(canTransition('pending', 'cancel')).toBe(true);
    expect(canTransition('paid', 'ship')).toBe(true);
    expect(canTransition('paid', 'refund')).toBe(true);
    expect(canTransition('shipped', 'deliver')).toBe(true);
    expect(canTransition('delivered', 'refund')).toBe(true);
  });
  test('returns false for forbidden transitions', () => {
    expect(canTransition('pending', 'ship')).toBe(false);
    expect(canTransition('shipped', 'refund')).toBe(false);
    expect(canTransition('cancelled', 'pay')).toBe(false);
    expect(canTransition('refunded', 'refund')).toBe(false);
  });
  test('never throws on invalid input and returns false', () => {
    expect(canTransition('nope' as unknown as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', 'nope' as unknown as OrderEvent['type'])).toBe(false);
    expect(canTransition('constructor' as unknown as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', 'toString' as unknown as OrderEvent['type'])).toBe(false);
    expect(canTransition(undefined as unknown as OrderState, undefined as unknown as OrderEvent['type'])).toBe(false);
    expect(canTransition(null as unknown as OrderState, null as unknown as OrderEvent['type'])).toBe(false);
  });
});

// SPEC: replay applies events from pending by default and returns state + history
describe('SPEC: replay', () => {
  test('defaults to pending and returns final state', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }]);
    expect(result.state).toBe('shipped');
  });
  test('history starts with the initial state and includes every state reached', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result.history).toEqual(['pending', 'paid', 'shipped', 'delivered']);
    expect(result.state).toBe('delivered');
  });
  test('empty event list returns initial state and history of one', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
  test('honours a custom initial state', () => {
    expect(replay([{ type: 'refund' }], 'delivered')).toEqual({
      state: 'refunded',
      history: ['delivered', 'refunded'],
    });
  });
  test('throws InvalidTransitionError on an invalid event in the middle', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'deliver' }, { type: 'ship' }])).toThrow(
      InvalidTransitionError,
    );
  });
  test('throws InvalidTransitionError on an invalid initial state', () => {
    expect(() => replay([], 'shipped2' as unknown as OrderState)).toThrow(InvalidTransitionError);
  });
  test('throws InvalidTransitionError when events is not an array', () => {
    expect(() => replay(null as unknown as OrderEvent[])).toThrow(InvalidTransitionError);
  });
  test('does not mutate the caller events array', () => {
    const events: OrderEvent[] = [{ type: 'pay' }];
    replay(events);
    expect(events).toEqual([{ type: 'pay' }]);
  });
});
