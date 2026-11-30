import { describe, it, expect } from 'vitest';
import { canTransition } from '../src/index';

const valid: [string, string][] = [
  ['pending', 'pay'], ['paid', 'ship'], ['shipped', 'deliver'],
  ['pending', 'cancel'], ['paid', 'refund'], ['delivered', 'refund'],
];

describe('canTransition', () => {
  for (const [s, e] of valid) {
    it(`allows ${e} from ${s}`, () => expect(canTransition(s as any, e as any)).toBe(true));
  }

  it('rejects every other combination', () => {
    const states = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
    const events = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
    for (const s of states) {
      for (const e of events) {
        if (valid.some(([vs, ve]) => vs === s && ve === e)) continue;
        expect(canTransition(s as any, e as any), `${e} from ${s}`).toBe(false);
      }
    }
  });

  it('never throws on untrusted input', () => {
    const bad: any[] = [undefined, null, 1, {}, [], 'constructor', '__proto__', 'toString', 'PAID'];
    for (const a of bad) for (const b of bad) expect(canTransition(a, b)).toBe(false);
    expect(canTransition('pending', 'constructor' as any)).toBe(false);
    expect(canTransition('__proto__' as any, 'pay')).toBe(false);
  });
});
