import { describe, it, expect } from 'vitest';
import { canTransition, transition, replay, InvalidTransitionError } from '../src/index';

const states = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'] as const;
const events = ['pay', 'ship', 'deliver', 'cancel', 'refund'] as const;
const allowed: Record<string, string> = {
  'pending|pay': 'paid', 'pending|cancel': 'cancelled', 'paid|ship': 'shipped',
  'paid|refund': 'refunded', 'shipped|deliver': 'delivered', 'delivered|refund': 'refunded',
};

describe('transition table', () => {
  for (const s of states) for (const e of events) {
    const exp = allowed[`${s}|${e}`];
    it(`${s} + ${e}`, () => {
      expect(canTransition(s, e)).toBe(exp !== undefined);
      if (exp) expect(transition(s, { type: e })).toBe(exp);
      else expect(() => transition(s, { type: e })).toThrow(InvalidTransitionError);
    });
  }
});

describe('invalid input', () => {
  const badStates: unknown[] = [undefined, null, 'unknown', '', 'PENDING', 42, {}, '__proto__', 'constructor', 'toString', Symbol('x')];
  const badEvents: unknown[] = [undefined, null, {}, 'pay', 42, { type: 'PAY' }, { type: '' }, { type: null }, { type: 'constructor' }, { type: '__proto__' }, { type: 'toString' }, { type: Symbol('x') }, { type: {} }, []];
  it('canTransition never throws and returns false', () => {
    for (const s of badStates) for (const e of badEvents) expect(canTransition(s as any, e as any)).toBe(false);
    expect(canTransition('pending', undefined as any)).toBe(false);
  });
  it('transition throws InvalidTransitionError for bad states', () => {
    for (const s of badStates) expect(() => transition(s as any, { type: 'pay' })).toThrow(InvalidTransitionError);
  });
  it('transition throws InvalidTransitionError for bad events', () => {
    for (const e of badEvents) expect(() => transition('pending', e as any)).toThrow(InvalidTransitionError);
  });
  it('hostile objects still give InvalidTransitionError', () => {
    const evil = { get type(): string { throw new Error('boom'); } };
    expect(() => transition('pending', evil as any)).toThrow(InvalidTransitionError);
    const nullProto = Object.create(null);
    expect(() => transition(nullProto, { type: 'pay' })).toThrow(InvalidTransitionError);
    expect(() => transition('pending', { type: nullProto } as any)).toThrow(InvalidTransitionError);
    const p = new Proxy({}, { get() { throw new Error('x'); } });
    expect(() => transition('pending', p as any)).toThrow(InvalidTransitionError);
  });
  it('error carries state and eventType', () => {
    try { transition('shipped', { type: 'pay' }); expect.unreachable(); }
    catch (e: any) {
      expect(e).toBeInstanceOf(InvalidTransitionError);
      expect(e).toBeInstanceOf(Error);
      expect(e.state).toBe('shipped');
      expect(e.eventType).toBe('pay');
      expect(e.name).toBe('InvalidTransitionError');
    }
  });
  it('accepts a frozen event', () => {
    const ev = Object.freeze({ type: 'pay' as const });
    expect(transition('pending', ev)).toBe('paid');
  });
});

describe('replay', () => {
  it('empty list returns initial state and history', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
  it('full flow', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered', history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });
  it('refund after delivery', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }, { type: 'refund' }]).state).toBe('refunded');
  });
  it('custom initial state', () => {
    expect(replay([{ type: 'ship' }], 'paid')).toEqual({ state: 'shipped', history: ['paid', 'shipped'] });
    expect(replay([], 'delivered')).toEqual({ state: 'delivered', history: ['delivered'] });
  });
  it('undefined initial defaults to pending', () => {
    expect(replay([{ type: 'pay' }], undefined).history).toEqual(['pending', 'paid']);
  });
  it('throws on invalid event mid-list', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'ship' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }, null as any])).toThrow(InvalidTransitionError);
  });
  it('throws on events after terminal states', () => {
    expect(() => replay([{ type: 'cancel' }, { type: 'pay' }])).toThrow(InvalidTransitionError);
    expect(() => replay([{ type: 'pay' }, { type: 'refund' }, { type: 'refund' }])).toThrow(InvalidTransitionError);
  });
  it('throws on invalid initial state', () => {
    for (const s of ['bogus', null, 42, '__proto__', 'constructor'])
      expect(() => replay([], s as any)).toThrow(InvalidTransitionError);
  });
  it('throws on non-array events', () => {
    for (const ev of [null, 'pay', 42, {}, { length: 1, 0: { type: 'pay' } }])
      expect(() => replay(ev as any)).toThrow(InvalidTransitionError);
  });
  it('sparse array holes are invalid', () => {
    expect(() => replay([{ type: 'pay' }, , { type: 'ship' }] as any)).toThrow(InvalidTransitionError);
  });
  it('does not mutate input and returns fresh history', () => {
    const evs = [{ type: 'pay' as const }];
    const r1 = replay(evs);
    r1.history.push('refunded');
    expect(replay(evs).history).toEqual(['pending', 'paid']);
    expect(evs).toEqual([{ type: 'pay' }]);
  });
  it('error from replay is for the offending state/event', () => {
    try { replay([{ type: 'pay' }, { type: 'deliver' }]); expect.unreachable(); }
    catch (e: any) { expect(e.state).toBe('paid'); expect(e.eventType).toBe('deliver'); }
  });
});
