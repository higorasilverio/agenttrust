import { describe, it, expect } from 'vitest';
import { transition, InvalidTransitionError } from '../src/index';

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

describe('transition', () => {
  it.each(valid)('%s + %s -> %s', (s, e, n) => {
    expect(transition(s as any, { type: e as any })).toBe(n);
  });

  it('throws for every combination not in the table', () => {
    for (const s of states)
      for (const e of events) {
        if (valid.some(([a, b]) => a === s && b === e)) continue;
        expect(() => transition(s as any, { type: e as any })).toThrow(InvalidTransitionError);
      }
  });

  it('error carries state and eventType', () => {
    try {
      transition('paid', { type: 'cancel' });
      expect.unreachable();
    } catch (err: any) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      expect(err.state).toBe('paid');
      expect(err.eventType).toBe('cancel');
    }
  });

  it('throws for unknown strings, including Object.prototype names', () => {
    for (const bad of ['nope', '', 'constructor', 'toString', '__proto__', 'hasOwnProperty']) {
      expect(() => transition('pending', { type: bad as any })).toThrow(InvalidTransitionError);
      expect(() => transition(bad as any, { type: 'pay' })).toThrow(InvalidTransitionError);
    }
  });
});
