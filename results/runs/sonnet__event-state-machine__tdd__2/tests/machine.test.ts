import { describe, it, expect } from 'vitest';
import { transition, InvalidTransitionError, type OrderState, type OrderEventType } from '../src/index';

const valid: [OrderState, OrderEventType, OrderState][] = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];

describe('transition valid', () => {
  it.each(valid)('%s + %s -> %s', (s, e, n) => {
    expect(transition(s, { type: e })).toBe(n);
  });
});

const states: OrderState[] = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const events: OrderEventType[] = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
const invalid = states.flatMap((s) =>
  events.filter((e) => !valid.some(([vs, ve]) => vs === s && ve === e)).map((e) => [s, e] as const),
);

function catchErr(fn: () => unknown): InvalidTransitionError {
  try {
    fn();
  } catch (err) {
    expect(err).toBeInstanceOf(InvalidTransitionError);
    return err as InvalidTransitionError;
  }
  throw new Error('expected throw');
}

describe('transition invalid', () => {
  it.each(invalid)('%s + %s throws', (s, e) => {
    const err = catchErr(() => transition(s, { type: e }));
    expect(err.state).toBe(s);
    expect(err.eventType).toBe(e);
  });

  it.each(['constructor', '__proto__', 'toString', 'hasOwnProperty', '', 'PAY', 'unknown'])(
    'unknown event type %j throws',
    (e) => {
      expect(() => transition('pending', { type: e as never })).toThrow(InvalidTransitionError);
      expect(() => transition('paid', { type: e as never })).toThrow(InvalidTransitionError);
    },
  );

  it.each(['constructor', '__proto__', 'toString', '', 'PENDING', 'unknown'])(
    'unknown state %j throws with that state',
    (s) => {
      const err = catchErr(() => transition(s as never, { type: 'pay' }));
      expect(err.state).toBe(s);
      expect(err.eventType).toBe('pay');
    },
  );
});
