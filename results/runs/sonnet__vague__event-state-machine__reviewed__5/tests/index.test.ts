import { describe, it, expect } from 'vitest';
import { canTransition, transition, replay, InvalidTransitionError, type OrderEvent, type OrderState } from '../src/index';

const states = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'] as const;
const types = ['pay', 'ship', 'deliver', 'cancel', 'refund'] as const;
const allowed: Record<string, string> = {
  'pending:pay': 'paid', 'pending:cancel': 'cancelled', 'paid:ship': 'shipped',
  'paid:refund': 'refunded', 'shipped:deliver': 'delivered', 'delivered:refund': 'refunded',
};

describe('transition matrix', () => {
  for (const s of states) for (const t of types) {
    const exp = allowed[`${s}:${t}`];
    it(`${s} + ${t}`, () => {
      expect(canTransition(s, t)).toBe(exp !== undefined);
      if (exp) expect(transition(s, { type: t })).toBe(exp);
      else expect(() => transition(s, { type: t })).toThrow(InvalidTransitionError);
    });
  }
});

describe('untrusted input', () => {
  const bad: unknown[] = [null, undefined, {}, { type: 'constructor' }, { type: '__proto__' }, { type: 'toString' }, { type: 'PAY' }, { type: 5 }, 'pay'];
  it('transition throws InvalidTransitionError', () => {
    for (const e of bad) expect(() => transition('pending', e as OrderEvent)).toThrow(InvalidTransitionError);
  });
  it('unknown state throws', () => {
    for (const s of ['bogus', 'constructor', '__proto__', null, undefined])
      expect(() => transition(s as unknown as OrderState, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
  it('canTransition never throws', () => {
    for (const s of ['bogus', 'constructor', null, undefined, 3])
      for (const t of ['pay', 'constructor', '__proto__', null, undefined, {}])
        expect(canTransition(s as never, t as never)).toBe(false);
  });
  it('error carries state and event type', () => {
    expect(() => transition('pending', { type: 'ship' })).toThrowError(
      expect.objectContaining({ state: 'pending', eventType: 'ship' }),
    );
  });
});

describe('replay', () => {
  it('empty list', () => expect(replay([])).toEqual({ state: 'pending', history: ['pending'] }));
  it('full flow with history', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }])).toEqual({
      state: 'refunded', history: ['pending', 'paid', 'shipped', 'delivered', 'refunded'],
    });
  });
  it('custom initial', () => expect(replay([{ type: 'deliver' }], 'shipped').state).toBe('delivered'));
  it('throws on invalid event', () => {
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }, null as never])).toThrow(InvalidTransitionError);
  });
  it('throws on bad initial or non-array', () => {
    expect(() => replay([], 'bogus' as never)).toThrow(InvalidTransitionError);
    expect(() => replay(null as never)).toThrow(InvalidTransitionError);
  });
  it('does not mutate input', () => {
    const ev = [{ type: 'pay' as const }];
    replay(ev);
    expect(ev).toEqual([{ type: 'pay' }]);
  });
});
