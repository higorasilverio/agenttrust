import { describe, it, expect } from 'vitest';
import { canTransition } from '../src/index';

describe('canTransition', () => {
  it('allows valid transitions', () => {
    const ok: [string, string][] = [
      ['pending', 'pay'], ['paid', 'ship'], ['shipped', 'deliver'],
      ['pending', 'cancel'], ['paid', 'refund'], ['delivered', 'refund'],
    ];
    for (const [s, e] of ok) expect(canTransition(s as any, e as any)).toBe(true);
  });
  it('rejects everything else', () => {
    const states = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
    const evs = ['pay', 'ship', 'deliver', 'cancel', 'refund'];
    const ok = new Set(['pending pay', 'paid ship', 'shipped deliver', 'pending cancel', 'paid refund', 'delivered refund']);
    for (const s of states) for (const e of evs) expect(canTransition(s as any, e as any)).toBe(ok.has(`${s} ${e}`));
  });
  it('never throws on garbage and returns false', () => {
    for (const s of ['constructor', '__proto__', 'toString', null, undefined, 42, {}])
      for (const e of ['constructor', '__proto__', 'hasOwnProperty', null, undefined, 1, {}])
        expect(canTransition(s as any, e as any)).toBe(false);
  });
});
