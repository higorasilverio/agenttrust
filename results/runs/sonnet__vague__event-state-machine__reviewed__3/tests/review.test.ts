import { describe, it, expect } from 'vitest';
import { canTransition, transition, replay, InvalidTransitionError } from '../src/index';

const states = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'] as const;
const events = ['pay', 'ship', 'deliver', 'cancel', 'refund'] as const;
const allowed: Record<string, string> = {
  'pending:pay': 'paid', 'pending:cancel': 'cancelled', 'paid:ship': 'shipped',
  'paid:refund': 'refunded', 'shipped:deliver': 'delivered', 'delivered:refund': 'refunded',
};

describe('full matrix', () => {
  for (const s of states) for (const e of events) {
    const exp = allowed[`${s}:${e}`];
    it(`${s} + ${e}`, () => {
      expect(canTransition(s, e)).toBe(exp !== undefined);
      if (exp) expect(transition(s, { type: e })).toBe(exp);
      else expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
    });
  }
});

describe('untrusted input', () => {
  const badTypes: any[] = ['', 'PAY', 'toString', '__proto__', 'constructor', 'hasOwnProperty', undefined, null, 1, {}, [], Symbol('x')];
  badTypes.forEach((t, i) => {
    it(`transition rejects bad type #${i}`, () => {
      expect(() => transition('pending', { type: t })).toThrow(InvalidTransitionError);
      expect(canTransition('pending', t)).toBe(false);
    });
  });
  const badEvents: any[] = [null, undefined, 5, 'pay', [], {}];
  badEvents.forEach((ev, i) => {
    it(`transition rejects bad event #${i}`, () => {
      expect(() => transition('pending', ev)).toThrow(InvalidTransitionError);
    });
  });
  const badStates: any[] = ['', 'PENDING', 'toString', '__proto__', null, undefined, 3, {}];
  badStates.forEach((st, i) => {
    it(`bad state #${i}`, () => {
      expect(() => transition(st, { type: 'pay' })).toThrow(InvalidTransitionError);
      expect(canTransition(st, 'pay')).toBe(false);
    });
  });
  it('canTransition never throws on hostile values', () => {
    const hostile = { toString() { throw new Error('x'); } } as any;
    expect(canTransition(hostile, hostile)).toBe(false);
    expect(canTransition(Object.create(null), Object.create(null))).toBe(false);
  });
  it('transition with hostile values throws InvalidTransitionError', () => {
    const hostile = { toString() { throw new Error('x'); } } as any;
    expect(() => transition(hostile, { type: hostile })).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: Object.create(null) } as any)).toThrow(InvalidTransitionError);
  });
  it('event whose type getter throws gives InvalidTransitionError', () => {
    const ev = { get type(): any { throw new Error('boom'); } };
    expect(() => transition('pending', ev as any)).toThrow(InvalidTransitionError);
  });
});

describe('error shape', () => {
  it('carries state and eventType', () => {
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
  it('happy path history', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }])).toEqual({
      state: 'refunded', history: ['pending', 'paid', 'shipped', 'delivered', 'refunded'],
    });
  });
  it('custom initial', () => {
    expect(replay([{ type: 'deliver' }], 'shipped')).toEqual({ state: 'delivered', history: ['shipped', 'delivered'] });
    expect(replay([], 'paid')).toEqual({ state: 'paid', history: ['paid'] });
  });
  it('explicit undefined initial defaults to pending', () => {
    expect(replay([], undefined).state).toBe('pending');
  });
  it('invalid event mid-list throws', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
  });
  it('events after terminal state throw', () => {
    expect(() => replay([{ type: 'cancel' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
  });
  it('invalid initial throws', () => {
    expect(() => replay([], 'bogus' as any)).toThrow(InvalidTransitionError);
    expect(() => replay([], null as any)).toThrow(InvalidTransitionError);
    expect(() => replay([], 'toString' as any)).toThrow(InvalidTransitionError);
  });
  it('non-array events throw', () => {
    const bads: any[] = [null, undefined, 'pay', 5, {}, { length: 1, 0: { type: 'pay' } }];
    for (const bad of bads) expect(() => replay(bad)).toThrow(InvalidTransitionError);
  });
  it('garbage elements throw', () => {
    const bads: any[] = [null, undefined, 'pay', 3, {}];
    for (const bad of bads) expect(() => replay([bad])).toThrow(InvalidTransitionError);
  });
  it('sparse array hole throws', () => {
    expect(() => replay(new Array(1) as any)).toThrow(InvalidTransitionError);
  });
  it('does not mutate input and returns fresh history', () => {
    const evs = [{ type: 'pay' as const }];
    const a = replay(evs);
    a.history.push('shipped');
    expect(replay(evs).history).toEqual(['pending', 'paid']);
    expect(evs).toEqual([{ type: 'pay' }]);
  });
});
