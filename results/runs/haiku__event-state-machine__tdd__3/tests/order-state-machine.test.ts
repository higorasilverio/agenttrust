import { describe, it, expect } from 'vitest';
import {
  canTransition,
  transition,
  replay,
  InvalidTransitionError,
  type OrderState,
  type OrderEvent,
} from '../src/index';

describe('valid transitions (rule 2)', () => {
  it('pending + pay -> paid', () => {
    expect(transition('pending', { type: 'pay' })).toBe('paid');
  });

  it('pending + cancel -> cancelled', () => {
    expect(transition('pending', { type: 'cancel' })).toBe('cancelled');
  });

  it('paid + ship -> shipped', () => {
    expect(transition('paid', { type: 'ship' })).toBe('shipped');
  });

  it('paid + refund -> refunded', () => {
    expect(transition('paid', { type: 'refund' })).toBe('refunded');
  });

  it('shipped + deliver -> delivered', () => {
    expect(transition('shipped', { type: 'deliver' })).toBe('delivered');
  });

  it('delivered + refund -> refunded', () => {
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
  });
});

describe('invalid transitions throw (rules 1 and 3)', () => {
  it('a paid order cannot be cancelled', () => {
    expect(() => transition('paid', { type: 'cancel' })).toThrow(InvalidTransitionError);
  });

  it('cancelled accepts no event', () => {
    const events = ['pay', 'ship', 'deliver', 'cancel', 'refund'] as const;
    for (const type of events) {
      expect(() => transition('cancelled', { type })).toThrow(InvalidTransitionError);
    }
  });

  it('refunded accepts no event', () => {
    const events = ['pay', 'ship', 'deliver', 'cancel', 'refund'] as const;
    for (const type of events) {
      expect(() => transition('refunded', { type })).toThrow(InvalidTransitionError);
    }
  });

  it('pending cannot ship or deliver', () => {
    expect(() => transition('pending', { type: 'ship' })).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: 'deliver' })).toThrow(InvalidTransitionError);
  });

  it('the error carries the current state and the eventType', () => {
    try {
      transition('shipped', { type: 'cancel' });
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      const e = err as InvalidTransitionError;
      expect(e.state).toBe('shipped');
      expect(e.eventType).toBe('cancel');
      expect(e.name).toBe('InvalidTransitionError');
    }
  });
});

describe('unknown states and event types (rule 4)', () => {
  it('throws for an unknown event type string', () => {
    expect(() => transition('pending', { type: 'explode' } as unknown as OrderEvent)).toThrow(
      InvalidTransitionError,
    );
  });

  it('throws for an unknown state string', () => {
    expect(() => transition('lost' as unknown as OrderState, { type: 'pay' })).toThrow(
      InvalidTransitionError,
    );
  });

  it('throws for a prototype-like key instead of returning a prototype value', () => {
    expect(() => transition('pending', { type: 'constructor' } as unknown as OrderEvent)).toThrow(
      InvalidTransitionError,
    );
    expect(() => transition('__proto__' as unknown as OrderState, { type: 'pay' })).toThrow(
      InvalidTransitionError,
    );
  });

  it('reports the unknown state and eventType in the error', () => {
    try {
      transition('lost' as unknown as OrderState, { type: 'pay' });
      expect.unreachable('should have thrown');
    } catch (err) {
      const e = err as InvalidTransitionError;
      expect(e).toBeInstanceOf(InvalidTransitionError);
      expect(e.state).toBe('lost');
      expect(e.eventType).toBe('pay');
    }
  });
});

describe('canTransition (rule 5)', () => {
  it('returns true for every transition in the table', () => {
    expect(canTransition('pending', 'pay')).toBe(true);
    expect(canTransition('pending', 'cancel')).toBe(true);
    expect(canTransition('paid', 'ship')).toBe(true);
    expect(canTransition('paid', 'refund')).toBe(true);
    expect(canTransition('shipped', 'deliver')).toBe(true);
    expect(canTransition('delivered', 'refund')).toBe(true);
  });

  it('returns false for a transition not in the table', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
    expect(canTransition('pending', 'ship')).toBe(false);
    expect(canTransition('shipped', 'refund')).toBe(false);
  });

  it('returns false for terminal states', () => {
    for (const type of ['pay', 'ship', 'deliver', 'cancel', 'refund'] as const) {
      expect(canTransition('cancelled', type)).toBe(false);
      expect(canTransition('refunded', type)).toBe(false);
    }
  });

  it('never throws, and returns false for unknown strings', () => {
    expect(canTransition('pending', 'explode' as unknown as never)).toBe(false);
    expect(canTransition('lost' as unknown as OrderState, 'pay')).toBe(false);
    expect(canTransition('pending', 'constructor' as unknown as never)).toBe(false);
    expect(canTransition('__proto__' as unknown as OrderState, 'pay')).toBe(false);
    expect(canTransition(undefined as unknown as OrderState, 'pay')).toBe(false);
  });
});

describe('replay (rules 6, 7, 8)', () => {
  it('defaults initial state to pending and applies events in order', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result.state).toBe('delivered');
    expect(result.history).toEqual(['pending', 'paid', 'shipped', 'delivered']);
  });

  it('honours an explicit initial state', () => {
    const result = replay([{ type: 'refund' }], 'delivered');
    expect(result.state).toBe('refunded');
    expect(result.history).toEqual(['delivered', 'refunded']);
  });

  it('history has one entry per event plus the initial state', () => {
    const result = replay([{ type: 'pay' }, { type: 'refund' }]);
    expect(result.history).toHaveLength(3);
    expect(result.history[0]).toBe('pending');
  });

  it('an empty event list returns the initial state with history of one', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
    expect(replay([], 'paid')).toEqual({ state: 'paid', history: ['paid'] });
  });

  it('throws InvalidTransitionError on the first invalid event', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'cancel' }, { type: 'ship' }];
    try {
      replay(events);
      expect.unreachable('should have thrown');
    } catch (err) {
      const e = err as InvalidTransitionError;
      expect(e).toBeInstanceOf(InvalidTransitionError);
      expect(e.state).toBe('paid');
      expect(e.eventType).toBe('cancel');
    }
  });

  it('throws for an unknown event type inside replay', () => {
    expect(() =>
      replay([{ type: 'pay' }, { type: 'bogus' } as unknown as OrderEvent]),
    ).toThrow(InvalidTransitionError);
  });

  it('does not change its input array or event objects', () => {
    const events: OrderEvent[] = [{ type: 'pay' }, { type: 'ship' }];
    const snapshot = JSON.parse(JSON.stringify(events));
    const frozen = Object.freeze(events.map((e) => Object.freeze({ ...e })));
    replay(frozen);
    expect(frozen).toEqual(snapshot);
    expect(frozen).toHaveLength(2);
  });

  it('does not mutate the initial value or the events when they are reused', () => {
    const events: OrderEvent[] = [{ type: 'pay' }];
    replay(events);
    replay(events);
    expect(events).toEqual([{ type: 'pay' }]);
  });
});
