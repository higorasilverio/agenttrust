import { describe, it, expect } from 'vitest';
import { canTransition } from '../src/index';

const valid: [string, string][] = [
  ['pending', 'pay'], ['paid', 'ship'], ['shipped', 'deliver'],
  ['pending', 'cancel'], ['paid', 'refund'], ['delivered', 'refund'],
];

describe('canTransition', () => {
  it.each(valid)('allows %s + %s', (s, e) => {
    expect(canTransition(s as any, e as any)).toBe(true);
  });
  it('rejects everything else', () => {
    const states = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
    const events = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
    for (const s of states) for (const e of events) {
      const expected = valid.some(([vs, ve]) => vs === s && ve === e);
      expect(canTransition(s as any, e as any)).toBe(expected);
    }
  });
  it('never throws on garbage', () => {
    for (const bad of [undefined, null, 42, {}, 'constructor', '__proto__', 'toString']) {
      expect(canTransition(bad as any, 'pay')).toBe(false);
      expect(canTransition('pending', bad as any)).toBe(false);
    }
  });
});
