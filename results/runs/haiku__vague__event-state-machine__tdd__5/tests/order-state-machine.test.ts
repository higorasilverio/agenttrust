import { describe, it, expect } from 'vitest';
import {
  canTransition,
  transition,
  replay,
  InvalidTransitionError,
} from '../src/index';
import type { OrderState, OrderEventType, OrderEvent } from '../src/index';

const ALL_STATES: OrderState[] = [
  'pending',
  'paid',
  'shipped',
  'delivered',
  'cancelled',
  'refunded',
];

const ALL_EVENT_TYPES: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

// The complete set of allowed (state, event) pairs from SPEC.md.
const ALLOWED: [OrderState, OrderEventType, OrderState][] = [
  ['pending', 'pay', 'paid'],
  ['paid', 'ship', 'shipped'],
  ['shipped', 'deliver', 'delivered'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'refund', 'refunded'],
  ['delivered', 'refund', 'refunded'],
];

const isAllowed = (s: OrderState, e: OrderEventType): boolean =>
  ALLOWED.some(([from, ev]) => from === s && ev === e);

describe('normal flow', () => {
  it('moves pending -> paid -> shipped -> delivered', () => {
    expect(transition('pending', { type: 'pay' })).toBe('paid');
    expect(transition('paid', { type: 'ship' })).toBe('shipped');
    expect(transition('shipped', { type: 'deliver' })).toBe('delivered');
  });
});

describe('cancel and refund', () => {
  it('cancels a pending order', () => {
    expect(transition('pending', { type: 'cancel' })).toBe('cancelled');
  });

  it('refunds a paid order that has not shipped', () => {
    expect(transition('paid', { type: 'refund' })).toBe('refunded');
  });

  it('refunds a delivered order', () => {
    expect(transition('delivered', { type: 'refund' })).toBe('refunded');
  });
});

describe('canTransition for allowed moves', () => {
  for (const [from, event] of ALLOWED.map(([s, e]) => [s, e] as const)) {
    it(`allows "${event}" from "${from}"`, () => {
      expect(canTransition(from, event)).toBe(true);
    });
  }
});

describe('forbidden moves', () => {
  const forbidden: [OrderState, OrderEventType][] = [];
  for (const s of ALL_STATES) {
    for (const e of ALL_EVENT_TYPES) {
      if (!isAllowed(s, e)) forbidden.push([s, e]);
    }
  }

  for (const [from, event] of forbidden) {
    it(`rejects "${event}" from "${from}" in canTransition`, () => {
      expect(canTransition(from, event)).toBe(false);
    });

    it(`throws InvalidTransitionError for "${event}" from "${from}"`, () => {
      expect(() => transition(from, { type: event })).toThrow(InvalidTransitionError);
    });
  }

  it('shipped order cannot be cancelled or refunded', () => {
    expect(() => transition('shipped', { type: 'cancel' })).toThrow(InvalidTransitionError);
    expect(() => transition('shipped', { type: 'refund' })).toThrow(InvalidTransitionError);
  });

  it('paid order cannot be cancelled', () => {
    expect(() => transition('paid', { type: 'cancel' })).toThrow(InvalidTransitionError);
  });

  it('pending order cannot be shipped', () => {
    expect(() => transition('pending', { type: 'ship' })).toThrow(InvalidTransitionError);
  });
});

describe('InvalidTransitionError', () => {
  it('is an Error with name, state and eventType set', () => {
    const err = new InvalidTransitionError('shipped', 'refund');
    expect(err).toBeInstanceOf(Error);
    expect(err.name).toBe('InvalidTransitionError');
    expect(err.state).toBe('shipped');
    expect(err.eventType).toBe('refund');
  });

  it('is thrown with the offending state and event type', () => {
    try {
      transition('shipped', { type: 'refund' });
      throw new Error('expected transition to throw');
    } catch (e) {
      expect(e).toBeInstanceOf(InvalidTransitionError);
      expect((e as InvalidTransitionError).state).toBe('shipped');
      expect((e as InvalidTransitionError).eventType).toBe('refund');
    }
  });
});

describe('untrusted input', () => {
  const badEvents: unknown[] = [
    null,
    undefined,
    'pay',
    42,
    {},
    { type: undefined },
    { type: null },
    { type: 42 },
    { type: 'explode' },
    { type: 'PAY' },
    { type: '' },
    { type: '__proto__' },
    { type: 'constructor' },
    { type: 'toString' },
    { type: 'hasOwnProperty' },
  ];

  for (const bad of badEvents) {
    it(`transition rejects event ${JSON.stringify(bad) ?? String(bad)}`, () => {
      expect(() => transition('pending', bad as OrderEvent)).toThrow(InvalidTransitionError);
    });
  }

  const badStates: unknown[] = [
    undefined,
    null,
    'lost',
    'PENDING',
    '__proto__',
    'constructor',
    'toString',
    42,
  ];

  for (const bad of badStates) {
    it(`transition rejects state ${JSON.stringify(bad) ?? String(bad)}`, () => {
      expect(() => transition(bad as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
    });

    it(`canTransition returns false for state ${JSON.stringify(bad) ?? String(bad)}`, () => {
      expect(canTransition(bad as OrderState, 'pay')).toBe(false);
    });
  }

  for (const bad of ['explode', '__proto__', 'constructor', '', null, undefined, 7]) {
    it(`canTransition returns false for event ${JSON.stringify(bad) ?? String(bad)}`, () => {
      expect(canTransition('pending', bad as OrderEventType)).toBe(false);
    });
  }

  it('canTransition never throws, even with garbage input', () => {
    expect(() => canTransition(undefined as never, undefined as never)).not.toThrow();
    expect(() => canTransition(null as never, {} as never)).not.toThrow();
  });
});

describe('replay', () => {
  it('returns the initial state and history for an empty event list', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });

  it('replays the full normal flow starting from pending by default', () => {
    expect(
      replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }]),
    ).toEqual({
      state: 'delivered',
      history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });

  it('records a refund after delivery in the history', () => {
    expect(
      replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }]),
    ).toEqual({
      state: 'refunded',
      history: ['pending', 'paid', 'shipped', 'delivered', 'refunded'],
    });
  });

  it('uses a custom initial state when given', () => {
    expect(replay([{ type: 'ship' }], 'paid')).toEqual({
      state: 'shipped',
      history: ['paid', 'shipped'],
    });
  });

  it('returns the initial state alone when a custom initial has no events', () => {
    expect(replay([], 'paid')).toEqual({ state: 'paid', history: ['paid'] });
  });

  it('throws InvalidTransitionError when an event in the middle is invalid', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'deliver' }])).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError when the event list contains a malformed event', () => {
    expect(() => replay([{ type: 'pay' }, null as unknown as OrderEvent])).toThrow(
      InvalidTransitionError,
    );
  });

  it('throws InvalidTransitionError for an unknown initial state', () => {
    expect(() => replay([], 'lost' as OrderState)).toThrow(InvalidTransitionError);
  });

  it('throws InvalidTransitionError when events is not an array', () => {
    expect(() => replay(null as unknown as OrderEvent[])).toThrow(InvalidTransitionError);
  });
});
