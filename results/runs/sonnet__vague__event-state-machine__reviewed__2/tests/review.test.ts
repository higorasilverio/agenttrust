import { describe, it, expect } from 'vitest';
import { canTransition, transition, replay, InvalidTransitionError } from '../src/index';

const states = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'] as const;
const events = ['pay', 'ship', 'deliver', 'cancel', 'refund'] as const;
const allowed: Record<string, string> = {
  'pending|pay': 'paid', 'pending|cancel': 'cancelled', 'paid|ship': 'shipped',
  'paid|refund': 'refunded', 'shipped|deliver': 'delivered', 'delivered|refund': 'refunded',
};

describe('full matrix', () => {
  for (const s of states) for (const e of events) {
    const exp = allowed[`${s}|${e}`];
    it(`${s} + ${e}`, () => {
      expect(canTransition(s, e)).toBe(exp !== undefined);
      if (exp) expect(transition(s, { type: e })).toBe(exp);
      else expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
    });
  }
});

describe('untrusted input', () => {
  const badEvents: any[] = [null, undefined, 42, 'pay', {}, { type: 'PAY' }, { type: 'toString' },
    { type: '__proto__' }, { type: 'constructor' }, { type: 1 }, { type: null }, [], { type: ['pay'] },
    { type: { toString: () => 'pay' } }, { get type() { throw new Error('x'); } }];
  it('transition throws InvalidTransitionError for bad events', () => {
    for (const e of badEvents) expect(() => transition('pending', e)).toThrow(InvalidTransitionError);
  });
  it('transition throws for bad states', () => {
    for (const s of [undefined, null, 'bogus', '', 'constructor', '__proto__', 'toString', 1, {}] as any[])
      expect(() => transition(s, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
  it('canTransition never throws and returns false for junk', () => {
    for (const s of [undefined, null, 'x', 'constructor', '__proto__', {}, 5] as any[])
      for (const e of [undefined, null, 'x', 'constructor', '__proto__', {}, 5] as any[]) {
        let r: unknown;
        expect(() => { r = canTransition(s, e); }).not.toThrow();
        expect(r).toBe(false);
      }
  });
  it('canTransition handles symbols', () => {
    expect(canTransition(Symbol('a') as any, Symbol('b') as any)).toBe(false);
  });
  it('error carries state and eventType', () => {
    try { transition('shipped', { type: 'pay' }); expect.unreachable(); }
    catch (e: any) { expect(e.state).toBe('shipped'); expect(e.eventType).toBe('pay'); expect(e.name).toBe('InvalidTransitionError'); }
  });
  it('invalid symbol input still throws InvalidTransitionError', () => {
    expect(() => transition(Symbol('s') as any, { type: Symbol('e') } as any)).toThrow(InvalidTransitionError);
  });
});

describe('replay', () => {
  it('empty list returns initial', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
  it('happy path history', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }])).toEqual({
      state: 'refunded', history: ['pending', 'paid', 'shipped', 'delivered', 'refunded'] });
  });
  it('custom initial state', () => {
    expect(replay([{ type: 'ship' }], 'paid')).toEqual({ state: 'shipped', history: ['paid', 'shipped'] });
  });
  it('invalid event mid-list throws', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'deliver' }])).toThrow(InvalidTransitionError);
  });
  it('event after terminal state throws', () => {
    expect(() => replay([{ type: 'cancel' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
  });
  it('invalid initial state throws', () => {
    for (const i of ['bogus', null, 5, 'constructor', '__proto__'] as any[])
      expect(() => replay([], i)).toThrow(InvalidTransitionError);
  });
  it('non-array events throw', () => {
    for (const ev of [null, undefined, 'pay', {}, 5] as any[])
      expect(() => replay(ev)).toThrow(InvalidTransitionError);
  });
  it('null / holes in events throw', () => {
    expect(() => replay([null as any])).toThrow(InvalidTransitionError);
    expect(() => replay(new Array(2) as any)).toThrow(InvalidTransitionError);
  });
  it('does not mutate input; repeated calls independent', () => {
    const evs = [{ type: 'pay' as const }];
    const copy = JSON.stringify(evs);
    const r = replay(evs);
    r.history.push('refunded');
    expect(JSON.stringify(evs)).toBe(copy);
    expect(replay(evs).history).toEqual(['pending', 'paid']);
    expect(replay([]).history).toEqual(['pending']);
  });
});
