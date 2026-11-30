import { describe, it, expect } from 'vitest';
import {
  canTransition,
  transition,
  replay,
  InvalidTransitionError,
  type OrderState,
  type OrderEventType,
} from '../src/index';

// Requirements from SPEC.md (see comments on each test).
// Allowed: pending -pay-> paid, pending -cancel-> cancelled,
//          paid -ship-> shipped, shipped -deliver-> delivered,
//          paid -refund-> refunded, delivered -refund-> refunded.
// Nothing else is allowed.

const ALL_STATES: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const ALL_EVENTS: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

const bogusState = 'bogus' as unknown as OrderState;
const bogusEvent = 'explode' as unknown as OrderEventType;

describe('canTransition: allowed transitions', () => {
  // SPEC: normal flow pending -> paid
  it('allows pay from pending', () => {
    expect(canTransition('pending', 'pay')).toBe(true);
  });
  // SPEC: normal flow paid -> shipped
  it('allows ship from paid', () => {
    expect(canTransition('paid', 'ship')).toBe(true);
  });
  // SPEC: normal flow shipped -> delivered
  it('allows deliver from shipped', () => {
    expect(canTransition('shipped', 'deliver')).toBe(true);
  });
  // SPEC: a pending order can be cancelled
  it('allows cancel from pending', () => {
    expect(canTransition('pending', 'cancel')).toBe(true);
  });
  // SPEC: a paid order not shipped yet can be refunded
  it('allows refund from paid', () => {
    expect(canTransition('paid', 'refund')).toBe(true);
  });
  // SPEC: a delivered order can be refunded
  it('allows refund from delivered', () => {
    expect(canTransition('delivered', 'refund')).toBe(true);
  });
});

describe('canTransition: forbidden transitions', () => {
  // SPEC: "Nothing else is allowed." Shipping a pending order = shipped but never paid.
  it('forbids ship from pending (shipped but never paid)', () => {
    expect(canTransition('pending', 'ship')).toBe(false);
  });
  it('forbids deliver from pending', () => {
    expect(canTransition('pending', 'deliver')).toBe(false);
  });
  // SPEC: only paid-but-not-shipped or delivered orders can be refunded
  it('forbids refund from pending', () => {
    expect(canTransition('pending', 'refund')).toBe(false);
  });
  it('forbids cancel from paid', () => {
    expect(canTransition('paid', 'cancel')).toBe(false);
  });
  it('forbids pay from paid', () => {
    expect(canTransition('paid', 'pay')).toBe(false);
  });
  it('forbids refund from shipped (already shipped, not refundable)', () => {
    expect(canTransition('shipped', 'refund')).toBe(false);
  });
  it('forbids cancel from shipped', () => {
    expect(canTransition('shipped', 'cancel')).toBe(false);
  });
  it('forbids cancel from delivered', () => {
    expect(canTransition('delivered', 'cancel')).toBe(false);
  });
  it('forbids ship from delivered', () => {
    expect(canTransition('delivered', 'ship')).toBe(false);
  });
  it('forbids any event from cancelled (terminal)', () => {
    for (const ev of ALL_EVENTS) {
      expect(canTransition('cancelled', ev), `cancelled + ${ev}`).toBe(false);
    }
  });
  it('forbids any event from refunded (terminal)', () => {
    for (const ev of ALL_EVENTS) {
      expect(canTransition('refunded', ev), `refunded + ${ev}`).toBe(false);
    }
  });
});

describe('canTransition: never throws and answers no for untrusted input', () => {
  // SPEC: "canTransition only answers yes or no and never throws."
  it('returns false (does not throw) for an unknown state', () => {
    expect(() => canTransition(bogusState, 'pay')).not.toThrow();
    expect(canTransition(bogusState, 'pay')).toBe(false);
  });
  it('returns false (does not throw) for an unknown event type', () => {
    expect(() => canTransition('pending', bogusEvent)).not.toThrow();
    expect(canTransition('pending', bogusEvent)).toBe(false);
  });
  it('returns false (does not throw) for undefined inputs', () => {
    const s = undefined as unknown as OrderState;
    const e = undefined as unknown as OrderEventType;
    expect(() => canTransition(s, e)).not.toThrow();
    expect(canTransition(s, e)).toBe(false);
  });
  it('returns false (does not throw) for null inputs', () => {
    const s = null as unknown as OrderState;
    const e = null as unknown as OrderEventType;
    expect(() => canTransition(s, e)).not.toThrow();
    expect(canTransition(s, e)).toBe(false);
  });
  it('treats inherited object keys as unknown events, not transitions', () => {
    for (const key of ['toString', 'constructor', '__proto__', 'hasOwnProperty']) {
      expect(canTransition('pending', key as unknown as OrderEventType), key).toBe(false);
    }
  });
  it('treats inherited object keys as unknown states', () => {
    for (const key of ['toString', 'constructor', '__proto__']) {
      expect(() => canTransition(key as unknown as OrderState, 'pay'), key).not.toThrow();
      expect(canTransition(key as unknown as OrderState, 'pay'), key).toBe(false);
    }
  });
  it('is case-sensitive: "PAY" is not "pay"', () => {
    expect(canTransition('pending', 'PAY' as unknown as OrderEventType)).toBe(false);
  });
});

describe('transition: valid events', () => {
  // SPEC: normal flow
  it('moves pending to paid on pay', () => {
    expect(transition('pending', { type: 'pay' })).toBe('paid');
  });
  it('moves paid to shipped on ship', () => {
    expect(transition('paid', { type: 'ship' })).toBe('shipped');
  });
  it('moves shipped to delivered on deliver', () => {
    expect(transition('shipped', { type: 'deliver' })).toBe('delivered');
  });
  it('moves pending to cancelled on cancel', () => {
    expect(transition('pending', { type: 'cancel' })).toBe('cancelled');
  });
  it('moves paid to refunded on refund', () => {
    expect(transition('paid', { type: 'refund' })).toBe('refunded');
  });
  it('moves delivered to refunded on refund', () => {
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
  });
});

describe('transition: invalid input throws InvalidTransitionError', () => {
  // SPEC: "Anything invalid must throw InvalidTransitionError."
  it('throws InvalidTransitionError for a forbidden transition (pending + ship)', () => {
    expect(() => transition('pending', { type: 'ship' })).toThrow(InvalidTransitionError);
  });
  it('throws for a terminal state (cancelled + pay)', () => {
    expect(() => transition('cancelled', { type: 'pay' })).toThrow(InvalidTransitionError);
  });
  it('throws for an unknown event type', () => {
    expect(() => transition('pending', { type: bogusEvent })).toThrow(InvalidTransitionError);
  });
  it('throws for an event with no type field', () => {
    expect(() => transition('pending', {} as never)).toThrow(InvalidTransitionError);
  });
  it('throws for a null event', () => {
    expect(() => transition('pending', null as never)).toThrow(InvalidTransitionError);
  });
  it('throws for an undefined event', () => {
    expect(() => transition('pending', undefined as never)).toThrow(InvalidTransitionError);
  });
  it('throws for an event that is a bare string instead of an object', () => {
    expect(() => transition('pending', 'pay' as never)).toThrow(InvalidTransitionError);
  });
  it('throws for a numeric event type', () => {
    expect(() => transition('pending', { type: 1 } as never)).toThrow(InvalidTransitionError);
  });
  it('throws for an event type that is an object with a matching toString', () => {
    const type = { toString: () => 'pay' };
    expect(() => transition('pending', { type } as never)).toThrow(InvalidTransitionError);
  });
  it('throws for inherited key used as event type', () => {
    expect(() => transition('pending', { type: 'toString' } as never)).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: '__proto__' } as never)).toThrow(InvalidTransitionError);
  });
  it('throws for a wrong-case event type', () => {
    expect(() => transition('pending', { type: 'PAY' } as never)).toThrow(InvalidTransitionError);
  });
  it('throws InvalidTransitionError (not the raw error) when reading event.type throws', () => {
    const hostile = {
      get type(): never {
        throw new Error('hostile getter');
      },
    };
    expect(() => transition('pending', hostile as never)).toThrow(InvalidTransitionError);
  });
  it('throws for an unknown current state', () => {
    expect(() => transition(bogusState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
  it('throws for an undefined current state', () => {
    expect(() => transition(undefined as never, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
  it('throws for a state key that exists only on the prototype', () => {
    expect(() => transition('toString' as never, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
});

describe('InvalidTransitionError shape', () => {
  // SPEC: "InvalidTransitionError is already there; do not change its shape."
  it('exposes state and eventType and the name', () => {
    let caught: unknown;
    try {
      transition('pending', { type: 'ship' });
    } catch (e) {
      caught = e;
    }
    expect(caught).toBeInstanceOf(InvalidTransitionError);
    const err = caught as InvalidTransitionError;
    expect(err.state).toBe('pending');
    expect(err.eventType).toBe('ship');
    expect(err.name).toBe('InvalidTransitionError');
    expect(err).toBeInstanceOf(Error);
  });
});

describe('replay', () => {
  // SPEC: replay applies a list of events, starting from pending by default.
  it('starts from pending by default and returns the final state', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result.state).toBe('delivered');
  });

  // SPEC: history starts with the initial state.
  it('history starts with the initial state and has one entry per state', () => {
    const result = replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]);
    expect(result.history).toEqual(['pending', 'paid', 'shipped', 'delivered']);
  });

  it('empty event list returns the initial state with history of just that state', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });

  it('uses an explicit initial state when given', () => {
    const result = replay([{ type: 'ship' }], 'paid');
    expect(result.state).toBe('shipped');
    expect(result.history).toEqual(['paid', 'shipped']);
  });

  it('treats an explicit undefined initial state as the default pending', () => {
    expect(replay([{ type: 'pay' }], undefined).state).toBe('paid');
  });

  it('pay then refund ends refunded', () => {
    expect(replay([{ type: 'pay' }, { type: 'refund' }]).state).toBe('refunded');
  });

  it('a cancelled order cannot be refunded: cancel then refund throws', () => {
    expect(() => replay([{ type: 'cancel' }, { type: 'refund' }])).toThrow(InvalidTransitionError);
  });

  // SPEC: "Anything invalid must throw" — a bad event mid-list must throw, not return a partial result.
  it('throws if any event in the middle of the list is invalid', () => {
    expect(() =>
      replay([{ type: 'pay' }, { type: 'deliver' }, { type: 'ship' }]),
    ).toThrow(InvalidTransitionError);
  });

  it('throws for a null element inside the event list', () => {
    expect(() => replay([{ type: 'pay' }, null as never])).toThrow(InvalidTransitionError);
  });

  it('throws for an unknown event type inside the list', () => {
    expect(() => replay([{ type: 'pay' }, { type: bogusEvent }])).toThrow(InvalidTransitionError);
  });

  it('throws for an invalid initial state', () => {
    expect(() => replay([], bogusState)).toThrow(InvalidTransitionError);
  });

  it('throws for a non-array event list', () => {
    expect(() => replay(null as never)).toThrow(InvalidTransitionError);
    expect(() => replay({ type: 'pay' } as never)).toThrow(InvalidTransitionError);
  });

  it('does not mutate the input event list', () => {
    const events = [{ type: 'pay' as const }, { type: 'ship' as const }];
    const snapshot = JSON.stringify(events);
    replay(events);
    expect(JSON.stringify(events)).toBe(snapshot);
    expect(events).toHaveLength(2);
  });
});
