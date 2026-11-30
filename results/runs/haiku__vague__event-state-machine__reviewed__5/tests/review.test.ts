import { describe, it, expect } from 'vitest';
import {
  canTransition,
  transition,
  replay,
  InvalidTransitionError,
  type OrderState,
  type OrderEventType,
} from '../src/index';

// Requirements derived from SPEC.md (see review notes in the final reply).

describe('normal flow', () => {
  it('pending + pay -> paid', () => {
    expect(transition('pending', { type: 'pay' })).toBe('paid');
  });

  it('paid + ship -> shipped', () => {
    expect(transition('paid', { type: 'ship' })).toBe('shipped');
  });

  it('shipped + deliver -> delivered', () => {
    expect(transition('shipped', { type: 'deliver' })).toBe('delivered');
  });
});

describe('cancel and refund', () => {
  it('pending + cancel -> cancelled', () => {
    expect(transition('pending', { type: 'cancel' })).toBe('cancelled');
  });

  it('paid (not shipped) + refund -> refunded', () => {
    expect(transition('paid', { type: 'refund' })).toBe('refunded');
  });

  it('delivered + refund -> refunded', () => {
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
  });

  it('shipped + refund is rejected (order already shipped, not refundable)', () => {
    expect(canTransition('shipped', 'refund')).toBe(false);
    expect(() => transition('shipped', { type: 'refund' })).toThrow(InvalidTransitionError);
  });

  it('paid + cancel is rejected (only pending can be cancelled)', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
    expect(() => transition('paid', { type: 'cancel' })).toThrow(InvalidTransitionError);
  });

  it('shipped + cancel is rejected', () => {
    expect(canTransition('shipped', 'cancel')).toBe(false);
  });
});

describe('the transition table allows nothing else', () => {
  const allowed: Array<[OrderState, OrderEventType]> = [
    ['pending', 'pay'],
    ['pending', 'cancel'],
    ['paid', 'ship'],
    ['paid', 'refund'],
    ['shipped', 'deliver'],
    ['delivered', 'refund'],
  ];
  const states: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
  const events: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

  for (const state of states) {
    for (const event of events) {
      const isAllowed = allowed.some(([s, e]) => s === state && e === event);
      it(`canTransition(${state}, ${event}) is ${isAllowed}`, () => {
        expect(canTransition(state, event)).toBe(isAllowed);
      });
    }
  }
});

describe('terminal states', () => {
  it.each(['cancelled', 'refunded'] as const)('%s accepts no events', (state) => {
    for (const type of ['pay', 'ship', 'deliver', 'cancel', 'refund'] as const) {
      expect(canTransition(state, type)).toBe(false);
      expect(() => transition(state, { type })).toThrow(InvalidTransitionError);
    }
  });
});

describe('canTransition', () => {
  it('returns a boolean, not a truthy value', () => {
    expect(typeof canTransition('pending', 'pay')).toBe('boolean');
    expect(typeof canTransition('shipped', 'pay')).toBe('boolean');
  });

  it('never throws on garbage input', () => {
    expect(() => canTransition(null as never, undefined as never)).not.toThrow();
    expect(canTransition(null as never, undefined as never)).toBe(false);
    expect(canTransition(42 as never, {} as never)).toBe(false);
  });

  it('returns false for an unknown state', () => {
    expect(canTransition('bogus' as never, 'pay')).toBe(false);
  });

  it('returns false for an unknown event type', () => {
    expect(canTransition('pending', 'explode' as never)).toBe(false);
  });

  it('is case-sensitive on event types', () => {
    expect(canTransition('pending', 'PAY' as never)).toBe(false);
  });
});

describe('transition rejects invalid input with InvalidTransitionError', () => {
  it('unknown state', () => {
    expect(() => transition('bogus' as never, { type: 'pay' })).toThrow(InvalidTransitionError);
  });

  it('unknown event type', () => {
    expect(() => transition('pending', { type: 'explode' } as never)).toThrow(InvalidTransitionError);
  });

  it('null event', () => {
    expect(() => transition('pending', null as never)).toThrow(InvalidTransitionError);
  });

  it('undefined event', () => {
    expect(() => transition('pending', undefined as never)).toThrow(InvalidTransitionError);
  });

  it('event without a type field', () => {
    expect(() => transition('pending', {} as never)).toThrow(InvalidTransitionError);
  });

  it('event with a non-string type', () => {
    expect(() => transition('pending', { type: 1 } as never)).toThrow(InvalidTransitionError);
  });

  it('bare string instead of an event object', () => {
    expect(() => transition('pending', 'pay' as never)).toThrow(InvalidTransitionError);
  });

  it.each(['constructor', 'toString', '__proto__', 'hasOwnProperty'])(
    'inherited-looking event type "%s" is rejected',
    (type) => {
      expect(() => transition('pending', { type } as never)).toThrow(InvalidTransitionError);
      expect(canTransition('pending', type as never)).toBe(false);
    },
  );

  it('inherited-looking state name "constructor" is rejected', () => {
    expect(() => transition('constructor' as never, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(canTransition('constructor' as never, 'pay')).toBe(false);
  });

  it('error exposes name, state and eventType', () => {
    try {
      transition('shipped', { type: 'refund' });
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      expect(err).toBeInstanceOf(Error);
      const e = err as InvalidTransitionError;
      expect(e.name).toBe('InvalidTransitionError');
      expect(e.state).toBe('shipped');
      expect(e.eventType).toBe('refund');
    }
  });

  it('a hostile event whose type getter throws still yields InvalidTransitionError', () => {
    // Stricter reading of "do not trust the data": the failure must still be
    // reported as InvalidTransitionError, not as whatever the getter raised.
    const hostile = {
      get type(): string {
        throw new Error('boom');
      },
    };
    expect(() => transition('pending', hostile as never)).toThrow(InvalidTransitionError);
  });
});

describe('replay', () => {
  it('defaults the starting state to pending', () => {
    const result = replay([{ type: 'pay' }]);
    expect(result.state).toBe('paid');
    expect(result.history).toEqual(['pending', 'paid']);
  });

  it('empty event list returns the initial state and a one-element history', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });

  it('full normal flow produces the complete history', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result.state).toBe('delivered');
    expect(result.history).toEqual(['pending', 'paid', 'shipped', 'delivered']);
  });

  it('history length is events.length + 1', () => {
    const events = [{ type: 'pay' }, { type: 'refund' }] as const;
    const result = replay([...events]);
    expect(result.history).toHaveLength(events.length + 1);
  });

  it('honours an explicit initial state', () => {
    const result = replay([{ type: 'ship' }], 'paid');
    expect(result.state).toBe('shipped');
    expect(result.history).toEqual(['paid', 'shipped']);
  });

  it('throws InvalidTransitionError when any event is invalid, mid-list', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'deliver' }, { type: 'pay' }])).toThrow(
      InvalidTransitionError,
    );
  });

  it('throws for an invalid event element (undefined) inside the list', () => {
    expect(() => replay([{ type: 'pay' }, undefined as never])).toThrow(InvalidTransitionError);
  });

  it('throws for a sparse array hole', () => {
    const sparse: Array<{ type: string }> = [];
    sparse.length = 2;
    expect(() => replay(sparse as never)).toThrow(InvalidTransitionError);
  });

  it('throws for an unknown initial state', () => {
    expect(() => replay([], 'bogus' as never)).toThrow(InvalidTransitionError);
  });

  it('throws for an inherited-looking initial state', () => {
    expect(() => replay([], 'constructor' as never)).toThrow(InvalidTransitionError);
  });

  it('throws for null as the initial state', () => {
    expect(() => replay([], null as never)).toThrow(InvalidTransitionError);
  });

  it.each([null, undefined, 'pay', { type: 'pay' }, 42])(
    'throws InvalidTransitionError when events is not an array (%s)',
    (events) => {
      expect(() => replay(events as never)).toThrow(InvalidTransitionError);
    },
  );

  it('does not mutate the input array', () => {
    const events = [{ type: 'pay' }, { type: 'ship' }];
    const copy = JSON.stringify(events);
    replay(events);
    expect(JSON.stringify(events)).toBe(copy);
    expect(events).toHaveLength(2);
  });
});
