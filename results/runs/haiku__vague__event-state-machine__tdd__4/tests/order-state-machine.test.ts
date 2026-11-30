import { describe, it, expect } from 'vitest';
import { canTransition, transition, replay, InvalidTransitionError } from '../src/index';

describe('cancel and refund', () => {
  it('a pending order can be cancelled', () => {
    expect(transition('pending', { type: 'cancel' })).toBe('cancelled');
    expect(canTransition('pending', 'cancel')).toBe(true);
  });

  it('a paid order that is not shipped can be refunded', () => {
    expect(transition('paid', { type: 'refund' })).toBe('refunded');
    expect(canTransition('paid', 'refund')).toBe(true);
  });

  it('a delivered order can be refunded', () => {
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
    expect(canTransition('delivered', 'refund')).toBe(true);
  });

  it('a shipped order cannot be refunded', () => {
    expect(canTransition('shipped', 'refund')).toBe(false);
    expect(() => transition('shipped', { type: 'refund' })).toThrow(InvalidTransitionError);
  });

  it('a paid order cannot be cancelled', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
    expect(() => transition('paid', { type: 'cancel' })).toThrow(InvalidTransitionError);
  });
});

describe('impossible transitions are rejected', () => {
  it('shipping an unpaid order throws', () => {
    expect(canTransition('pending', 'ship')).toBe(false);
    expect(() => transition('pending', { type: 'ship' })).toThrow(InvalidTransitionError);
  });

  it('delivering a paid order throws', () => {
    expect(() => transition('paid', { type: 'deliver' })).toThrow(InvalidTransitionError);
  });

  it('paying twice throws', () => {
    expect(() => transition('paid', { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('cancelled and refunded are terminal', () => {
    for (const state of ['cancelled', 'refunded'] as const) {
      for (const type of ['pay', 'ship', 'deliver', 'cancel', 'refund'] as const) {
        expect(canTransition(state, type)).toBe(false);
        expect(() => transition(state, { type })).toThrow(InvalidTransitionError);
      }
    }
  });

  it('the thrown error carries the state and event type', () => {
    try {
      transition('shipped', { type: 'cancel' });
      expect.unreachable();
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      expect((err as InvalidTransitionError).state).toBe('shipped');
      expect((err as InvalidTransitionError).eventType).toBe('cancel');
    }
  });
});

describe('untrusted input from the queue', () => {
  const garbage: unknown[] = [null, undefined, 42, {}, { type: 42 }, { type: null }, [], true];

  it('canTransition never throws and returns false for garbage state or event type', () => {
    for (const bad of garbage) {
      expect(() => canTransition(bad as never, 'pay')).not.toThrow();
      expect(canTransition(bad as never, 'pay')).toBe(false);
      expect(() => canTransition('pending', bad as never)).not.toThrow();
      expect(canTransition('pending', bad as never)).toBe(false);
    }
    expect(canTransition('pay' as never, 'pay')).toBe(false);
  });

  it('canTransition returns false for unknown states and event types', () => {
    expect(canTransition('lost' as never, 'pay')).toBe(false);
    expect(canTransition('pending', 'teleport' as never)).toBe(false);
  });

  it('canTransition is not fooled by prototype property names', () => {
    expect(canTransition('constructor' as never, 'pay')).toBe(false);
    expect(canTransition('pending', 'toString' as never)).toBe(false);
    expect(canTransition('__proto__' as never, '__proto__' as never)).toBe(false);
  });

  it('canTransition is not fooled by separators inside values', () => {
    expect(canTransition('pending|pay' as never, 'x' as never)).toBe(false);
    expect(canTransition('pending' as never, 'pay|ship' as never)).toBe(false);
  });

  it('transition throws InvalidTransitionError for unknown state or event type', () => {
    expect(() => transition('lost' as never, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: 'teleport' as never })).toThrow(InvalidTransitionError);
    expect(() => transition('constructor' as never, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: 'constructor' as never })).toThrow(InvalidTransitionError);
  });

  it('transition throws InvalidTransitionError for malformed events instead of a TypeError', () => {
    for (const bad of garbage) {
      expect(() => transition('pending', bad as never)).toThrow(InvalidTransitionError);
    }
  });

  it('transition throws InvalidTransitionError even when the type is an object without a prototype', () => {
    const weird = Object.create(null) as unknown;
    expect(() => transition('pending', { type: weird as never })).toThrow(InvalidTransitionError);
    expect(() => transition(weird as never, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => replay([], weird as never)).toThrow(InvalidTransitionError);
  });
});

describe('replay', () => {
  it('applies events from pending by default and returns final state and history', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  it('with no events returns the initial state as the only history entry', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });

  it('starts from the given initial state', () => {
    expect(replay([{ type: 'ship' }], 'paid')).toEqual({
      state: 'shipped',
      history: ['paid', 'shipped'],
    });
  });

  it('records a refund as the final state', () => {
    expect(replay([{ type: 'pay' }, { type: 'refund' }])).toEqual({
      state: 'refunded',
      history: ['pending', 'paid', 'refunded'],
    });
  });

  it('throws InvalidTransitionError when any event in the sequence is invalid', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'deliver' }])).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError for an invalid initial state', () => {
    expect(() => replay([], 'lost' as never)).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError when events is not an array', () => {
    expect(() => replay(null as never)).toThrow(InvalidTransitionError);
    expect(() => replay({} as never)).toThrow(InvalidTransitionError);
  });

  it('does not mutate the input array', () => {
    const events = [{ type: 'pay' as const }, { type: 'ship' as const }];
    replay(events);
    expect(events).toEqual([{ type: 'pay' }, { type: 'ship' }]);
  });
});

describe('normal flow: pending → paid → shipped → delivered', () => {
  it('pay moves pending to paid', () => {
    expect(transition('pending', { type: 'pay' })).toBe('paid');
    expect(canTransition('pending', 'pay')).toBe(true);
  });

  it('ship moves paid to shipped', () => {
    expect(transition('paid', { type: 'ship' })).toBe('shipped');
    expect(canTransition('paid', 'ship')).toBe(true);
  });

  it('deliver moves shipped to delivered', () => {
    expect(transition('shipped', { type: 'deliver' })).toBe('delivered');
    expect(canTransition('shipped', 'deliver')).toBe(true);
  });
});
