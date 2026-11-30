import { describe, it, expect } from 'vitest';
import { canTransition } from '../src/index';

const valid = [
  ['pending', 'pay'],
  ['pending', 'cancel'],
  ['paid', 'ship'],
  ['paid', 'refund'],
  ['shipped', 'deliver'],
  ['delivered', 'refund'],
];
const states = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const events = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

describe('canTransition', () => {
  it('matches the table for every combination', () => {
    for (const s of states)
      for (const e of events) {
        const expected = valid.some(([a, b]) => a === s && b === e);
        expect(canTransition(s as any, e as any)).toBe(expected);
      }
  });

  it('never throws and returns false for garbage', () => {
    const bad: any[] = ['nope', '', 'constructor', '__proto__', 'toString', undefined, null, 42, {}];
    for (const b of bad) {
      expect(canTransition(b, 'pay')).toBe(false);
      expect(canTransition('pending', b)).toBe(false);
    }
  });
});
