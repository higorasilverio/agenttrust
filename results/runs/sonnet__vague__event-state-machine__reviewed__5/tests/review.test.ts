import { describe, it, expect } from 'vitest';
import { canTransition, transition, replay, InvalidTransitionError } from '../src/index';

const states = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'] as const;
const events = ['pay', 'ship', 'deliver', 'cancel', 'refund'] as const;
const valid: Record<string, Record<string, string>> = {
  pending: { pay: 'paid', cancel: 'cancelled' },
  paid: { ship: 'shipped', refund: 'refunded' },
  shipped: { deliver: 'delivered' },
  delivered: { refund: 'refunded' },
};

describe('transition table', () => {
  for (const s of states) {
    for (const e of events) {
      const exp = valid[s]?.[e];
      it(`${s} + ${e} -> ${exp ?? 'invalid'}`, () => {
        expect(canTransition(s, e)).toBe(exp !== undefined);
        if (exp) expect(transition(s, { type: e })).toBe(exp);
        else expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
      });
    }
  }
});

describe('untrusted input', () => {
  const badTypes: unknown[] = ['', 'PAY', ' pay', 'constructor', '__proto__', 'toString', 'hasOwnProperty', undefined, null, 1, {}, [], Symbol('x'), Object.create(null)];
  for (const [i, t] of badTypes.entries()) {
    it(`bad event type #${i} throws InvalidTransitionError`, () => {
      expect(() => transition('pending', { type: t } as any)).toThrow(InvalidTransitionError);
      expect(canTransition('pending', t as any)).toBe(false);
    });
  }
  for (const [i, ev] of [null, undefined, 'pay', 42, {}, [], () => 1].entries()) {
    it(`bad event object #${i} throws InvalidTransitionError`, () => {
      expect(() => transition('pending', ev as any)).toThrow(InvalidTransitionError);
    });
  }
  const badStates: unknown[] = ['', 'PENDING', 'constructor', '__proto__', undefined, null, 5, {}, Object.create(null), Symbol('s')];
  for (const [i, s] of badStates.entries()) {
    it(`bad state #${i} throws InvalidTransitionError / false`, () => {
      expect(() => transition(s as any, { type: 'pay' })).toThrow(InvalidTransitionError);
      expect(canTransition(s as any, 'pay')).toBe(false);
    });
  }
  it('canTransition never throws on weird input', () => {
    expect(() => canTransition(Object.create(null), Object.create(null))).not.toThrow();
    expect(() => canTransition(Symbol('a') as any, Symbol('b') as any)).not.toThrow();
  });
  it('throwing getter on event.type yields InvalidTransitionError', () => {
    const ev = {
      get type(): string {
        throw new Error('boom');
      },
    };
    expect(() => transition('pending', ev as any)).toThrow(InvalidTransitionError);
  });
  it('error carries state and eventType', () => {
    try {
      transition('shipped', { type: 'pay' });
      expect.unreachable();
    } catch (e: any) {
      expect(e).toBeInstanceOf(InvalidTransitionError);
      expect(e).toBeInstanceOf(Error);
      expect(e.state).toBe('shipped');
      expect(e.eventType).toBe('pay');
      expect(e.name).toBe('InvalidTransitionError');
    }
  });
});

describe('replay', () => {
  it('empty list returns initial', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
  it('full flow history', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }])).toEqual({
      state: 'refunded',
      history: ['pending', 'paid', 'shipped', 'delivered', 'refunded'],
    });
  });
  it('custom initial', () => {
    expect(replay([{ type: 'ship' }], 'paid')).toEqual({ state: 'shipped', history: ['paid', 'shipped'] });
  });
  it('explicit undefined initial defaults to pending', () => {
    expect(replay([], undefined).state).toBe('pending');
  });
  it('invalid event in middle throws', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'deliver' }])).toThrow(InvalidTransitionError);
  });
  it('event after terminal state throws', () => {
    expect(() => replay([{ type: 'cancel' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
  });
  it('malformed entries throw', () => {
    expect(() => replay([null as any])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }, undefined as any])).toThrow(InvalidTransitionError);
    const sparse = [{ type: 'pay' }, , { type: 'ship' }] as any;
    expect(() => replay(sparse)).toThrow(InvalidTransitionError);
  });
  it('non-array events throw InvalidTransitionError', () => {
    for (const v of [null, undefined, 'pay', {}, 5]) expect(() => replay(v as any)).toThrow(InvalidTransitionError);
  });
  it('invalid initial throws', () => {
    for (const v of ['bogus', null, 'constructor', 5, Object.create(null)]) {
      expect(() => replay([], v as any)).toThrow(InvalidTransitionError);
    }
  });
  it('does not mutate input or share history between calls', () => {
    const evs = [{ type: 'pay' as const }];
    const a = replay(evs);
    a.history.push('refunded');
    expect(replay(evs).history).toEqual(['pending', 'paid']);
    expect(evs).toEqual([{ type: 'pay' }]);
  });
  it('is independent across concurrent calls', async () => {
    const rs = await Promise.all([1, 2, 3].map(async () => replay([{ type: 'pay' }, { type: 'ship' }])));
    for (const r of rs) expect(r.state).toBe('shipped');
  });
});
