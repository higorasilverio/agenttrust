import { describe, it, expect } from 'vitest';
import { canTransition, transition, InvalidTransitionError } from '../src/index';

const valid: [string, string, string][] = [
  ['pending', 'pay', 'paid'],
  ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'],
  ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'],
  ['delivered', 'refund', 'refunded'],
];
const states = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const events = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
const isValid = (s: string, e: string) => valid.some(([a, b]) => a === s && b === e);

describe('transition', () => {
  it.each(valid)('%s + %s -> %s', (s, e, next) => {
    expect(transition(s as any, { type: e as any })).toBe(next);
  });

  for (const s of states) for (const e of events) {
    if (isValid(s, e)) continue;
    it(`rejects ${e} on ${s}`, () => {
      try {
        transition(s as any, { type: e as any });
        expect.unreachable();
      } catch (err) {
        expect(err).toBeInstanceOf(InvalidTransitionError);
        expect((err as InvalidTransitionError).state).toBe(s);
        expect((err as InvalidTransitionError).eventType).toBe(e);
      }
    });
  }

  it.each(['bogus', '', 'constructor', '__proto__', 'toString', 'hasOwnProperty'])(
    'rejects unknown event type %j',
    (e) => {
      expect(() => transition('pending', { type: e as any })).toThrow(InvalidTransitionError);
      expect(() => transition('paid', { type: e as any })).toThrow(InvalidTransitionError);
    },
  );

  it.each(['bogus', '', 'constructor', '__proto__', 'toString'])('rejects unknown state %j', (s) => {
    for (const e of events) {
      expect(() => transition(s as any, { type: e as any })).toThrow(InvalidTransitionError);
    }
  });
});

describe('canTransition', () => {
  for (const s of states) for (const e of events) {
    it(`${s} + ${e}`, () => {
      expect(canTransition(s as any, e as any)).toBe(isValid(s, e));
    });
  }

  it('never throws, returns false for garbage', () => {
    for (const bad of ['bogus', '', 'constructor', '__proto__', 'toString', undefined, null, 5, {}]) {
      expect(canTransition(bad as any, 'pay')).toBe(false);
      expect(canTransition('pending', bad as any)).toBe(false);
      expect(canTransition(bad as any, bad as any)).toBe(false);
    }
  });
});
