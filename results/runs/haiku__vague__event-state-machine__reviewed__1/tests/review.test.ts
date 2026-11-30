import { describe, it, expect } from 'vitest';
import {
  canTransition,
  transition,
  replay,
  InvalidTransitionError,
  type OrderState,
  type OrderEventType,
} from '../src/index';

// Requirements derived from SPEC.md (see comments per test).
// Allowed flow: pending -pay-> paid -ship-> shipped -deliver-> delivered
// Cancel: only from pending.  Refund: only from paid (not shipped) or delivered.

const ev = (type: unknown) => ({ type }) as { type: OrderEventType };

describe('canTransition: allowed transitions', () => {
  it('pending -> pay is allowed', () => {
    expect(canTransition('pending', 'pay')).toBe(true);
  });
  it('pending -> cancel is allowed', () => {
    expect(canTransition('pending', 'cancel')).toBe(true);
  });
  it('paid -> ship is allowed', () => {
    expect(canTransition('paid', 'ship')).toBe(true);
  });
  it('paid -> refund is allowed (paid but not shipped)', () => {
    expect(canTransition('paid', 'refund')).toBe(true);
  });
  it('shipped -> deliver is allowed', () => {
    expect(canTransition('shipped', 'deliver')).toBe(true);
  });
  it('delivered -> refund is allowed', () => {
    expect(canTransition('delivered', 'refund')).toBe(true);
  });
});

describe('canTransition: forbidden transitions', () => {
  it('cannot ship a pending order', () => {
    expect(canTransition('pending', 'ship')).toBe(false);
  });
  it('cannot deliver a pending order', () => {
    expect(canTransition('pending', 'deliver')).toBe(false);
  });
  it('cannot refund a pending order', () => {
    expect(canTransition('pending', 'refund')).toBe(false);
  });
  it('cannot pay twice', () => {
    expect(canTransition('paid', 'pay')).toBe(false);
  });
  it('cannot cancel a paid order', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
  });
  it('cannot refund a shipped order', () => {
    expect(canTransition('shipped', 'refund')).toBe(false);
  });
  it('cannot cancel a shipped order', () => {
    expect(canTransition('shipped', 'cancel')).toBe(false);
  });
  it('cannot ship before paying (shipped without paid)', () => {
    expect(canTransition('pending', 'ship')).toBe(false);
  });
  it('cannot cancel a delivered order', () => {
    expect(canTransition('delivered', 'cancel')).toBe(false);
  });
  it('cannot deliver a delivered order again', () => {
    expect(canTransition('delivered', 'deliver')).toBe(false);
  });
  it('cannot refund a cancelled order', () => {
    expect(canTransition('cancelled', 'refund')).toBe(false);
  });
  it('cannot pay a cancelled order', () => {
    expect(canTransition('cancelled', 'pay')).toBe(false);
  });
  it('cannot apply any event to a refunded order', () => {
    const events: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
    for (const e of events) expect(canTransition('refunded', e)).toBe(false);
  });
  it('cannot apply any event to a cancelled order', () => {
    const events: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
    for (const e of events) expect(canTransition('cancelled', e)).toBe(false);
  });
});

describe('canTransition: invalid input answers no and never throws', () => {
  it('unknown event type returns false', () => {
    expect(canTransition('pending', 'explode' as OrderEventType)).toBe(false);
  });
  it('unknown state returns false', () => {
    expect(canTransition('lost' as OrderState, 'pay')).toBe(false);
  });
  it('undefined state returns false without throwing', () => {
    expect(() => canTransition(undefined as unknown as OrderState, 'pay')).not.toThrow();
    expect(canTransition(undefined as unknown as OrderState, 'pay')).toBe(false);
  });
  it('null event type returns false without throwing', () => {
    expect(() => canTransition('pending', null as unknown as OrderEventType)).not.toThrow();
    expect(canTransition('pending', null as unknown as OrderEventType)).toBe(false);
  });
  it('prototype-ish names are not treated as events', () => {
    expect(canTransition('pending', 'constructor' as OrderEventType)).toBe(false);
    expect(canTransition('pending', '__proto__' as OrderEventType)).toBe(false);
  });
});

describe('transition: valid events return the next state', () => {
  it('pending + pay -> paid', () => {
    expect(transition('pending', ev('pay'))).toBe('paid');
  });
  it('pending + cancel -> cancelled', () => {
    expect(transition('pending', ev('cancel'))).toBe('cancelled');
  });
  it('paid + ship -> shipped', () => {
    expect(transition('paid', ev('ship'))).toBe('shipped');
  });
  it('paid + refund -> refunded', () => {
    expect(transition('paid', ev('refund'))).toBe('refunded');
  });
  it('shipped + deliver -> delivered', () => {
    expect(transition('shipped', ev('deliver'))).toBe('delivered');
  });
  it('delivered + refund -> refunded', () => {
    expect(transition('delivered', ev('refund'))).toBe('refunded');
  });
});

describe('transition: invalid events throw InvalidTransitionError', () => {
  it('shipping a pending order throws', () => {
    expect(() => transition('pending', ev('ship'))).toThrow(InvalidTransitionError);
  });
  it('refunding a shipped order throws', () => {
    expect(() => transition('shipped', ev('refund'))).toThrow(InvalidTransitionError);
  });
  it('cancelling a paid order throws', () => {
    expect(() => transition('paid', ev('cancel'))).toThrow(InvalidTransitionError);
  });
  it('any event on a refunded order throws', () => {
    expect(() => transition('refunded', ev('pay'))).toThrow(InvalidTransitionError);
  });
  it('unknown event type throws InvalidTransitionError', () => {
    expect(() => transition('pending', ev('teleport'))).toThrow(InvalidTransitionError);
  });
  it('missing event type throws InvalidTransitionError', () => {
    expect(() => transition('pending', {} as never)).toThrow(InvalidTransitionError);
  });
  it('null event throws InvalidTransitionError', () => {
    expect(() => transition('pending', null as never)).toThrow(InvalidTransitionError);
  });
  it('undefined event throws InvalidTransitionError', () => {
    expect(() => transition('pending', undefined as never)).toThrow(InvalidTransitionError);
  });
  it('a bare string instead of an event object throws InvalidTransitionError', () => {
    expect(() => transition('pending', 'pay' as never)).toThrow(InvalidTransitionError);
  });
  it('a non-string event type (number) throws InvalidTransitionError', () => {
    expect(() => transition('pending', ev(1))).toThrow(InvalidTransitionError);
  });
  it('an unknown current state throws InvalidTransitionError', () => {
    expect(() => transition('lost' as OrderState, ev('pay'))).toThrow(InvalidTransitionError);
  });
  it('an undefined current state throws InvalidTransitionError', () => {
    expect(() => transition(undefined as never, ev('pay'))).toThrow(InvalidTransitionError);
  });
  it('a throwing getter on the event throws InvalidTransitionError, not the raw error', () => {
    const hostile = {
      get type(): never {
        throw new Error('boom');
      },
    };
    expect(() => transition('pending', hostile as never)).toThrow(InvalidTransitionError);
  });
});

describe('InvalidTransitionError shape', () => {
  it('is an Error with name InvalidTransitionError', () => {
    const err = new InvalidTransitionError('shipped', 'refund');
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('InvalidTransitionError');
  });
  it('exposes state and eventType', () => {
    const err = new InvalidTransitionError('shipped', 'refund');
    expect(err.state).toBe('shipped');
    expect(err.eventType).toBe('refund');
  });
  it('thrown error carries the offending state and event type', () => {
    try {
      transition('shipped', ev('refund'));
      expect.unreachable('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(InvalidTransitionError);
      expect((e as InvalidTransitionError).state).toBe('shipped');
      expect((e as InvalidTransitionError).eventType).toBe('refund');
    }
  });
});

describe('replay', () => {
  it('starts from pending by default', () => {
    const r = replay([ev('pay')]);
    expect(r.history[0]).toBe('pending');
  });
  it('applies events in order to the normal flow', () => {
    const r = replay([ev('pay'), ev('ship'), ev('deliver')]);
    expect(r.state).toBe('delivered');
  });
  it('history starts with the initial state and records every state', () => {
    const r = replay([ev('pay'), ev('ship'), ev('deliver')]);
    expect(r.history).toEqual(['pending', 'paid', 'shipped', 'delivered']);
  });
  it('empty event list returns initial state with history of one entry', () => {
    const r = replay([]);
    expect(r).toEqual({ state: 'pending', history: ['pending'] });
  });
  it('honours an explicit initial state', () => {
    const r = replay([ev('refund')], 'delivered');
    expect(r.state).toBe('refunded');
    expect(r.history).toEqual(['delivered', 'refunded']);
  });
  it('cancel path: pending -> cancelled', () => {
    const r = replay([ev('cancel')]);
    expect(r).toEqual({ state: 'cancelled', history: ['pending', 'cancelled'] });
  });
  it('refund path after payment: pending -> paid -> refunded', () => {
    const r = replay([ev('pay'), ev('refund')]);
    expect(r).toEqual({ state: 'refunded', history: ['pending', 'paid', 'refunded'] });
  });
  it('throws InvalidTransitionError on an invalid event in the middle', () => {
    expect(() => replay([ev('pay'), ev('deliver'), ev('ship')])).toThrow(InvalidTransitionError);
  });
  it('shipped-then-refund sequence throws', () => {
    expect(() => replay([ev('pay'), ev('ship'), ev('refund')])).toThrow(InvalidTransitionError);
  });
  it('nothing is allowed after cancellation', () => {
    expect(() => replay([ev('cancel'), ev('pay')])).toThrow(InvalidTransitionError);
  });
  it('a null entry in the event list throws InvalidTransitionError', () => {
    expect(() => replay([ev('pay'), null as never])).toThrow(InvalidTransitionError);
  });
  it('an unknown event type in the list throws InvalidTransitionError', () => {
    expect(() => replay([ev('pay'), ev('bogus')])).toThrow(InvalidTransitionError);
  });
  it('non-array events throw InvalidTransitionError', () => {
    expect(() => replay(undefined as never)).toThrow(InvalidTransitionError);
    expect(() => replay('pay' as never)).toThrow(InvalidTransitionError);
  });
  it('unknown initial state throws InvalidTransitionError', () => {
    expect(() => replay([], 'lost' as OrderState)).toThrow(InvalidTransitionError);
  });
  it('does not mutate the input event list', () => {
    const events = [ev('pay'), ev('ship')];
    const snapshot = JSON.stringify(events);
    replay(events);
    expect(JSON.stringify(events)).toBe(snapshot);
  });
});
