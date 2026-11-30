import { describe, it, expect } from 'vitest';
import { canTransition, transition, replay, InvalidTransitionError, type OrderState, type OrderEventType } from '../src/index';

const valid: [string, string, string][] = [
  ['pending', 'pay', 'paid'], ['pending', 'cancel', 'cancelled'],
  ['paid', 'ship', 'shipped'], ['paid', 'refund', 'refunded'],
  ['shipped', 'deliver', 'delivered'], ['delivered', 'refund', 'refunded'],
];
const states = ['pending', 'paid', 'shipped', 'delivered', 'cancelled', 'refunded'];
const events = ['pay', 'ship', 'deliver', 'cancel', 'refund'];

describe('transitions', () => {
  for (const s of states) for (const e of events) {
    const exp = valid.find(v => v[0] === s && v[1] === e);
    it(`${s} + ${e}`, () => {
      expect(canTransition(s as OrderState, e as OrderEventType)).toBe(!!exp);
      if (exp) expect(transition(s as OrderState, { type: e as OrderEventType })).toBe(exp[2]);
      else expect(() => transition(s as OrderState, { type: e as OrderEventType })).toThrow(InvalidTransitionError);
    });
  }
  it('error carries state and eventType', () => {
    try { transition('paid', { type: 'cancel' }); expect.unreachable(); }
    catch (err) {
      expect(err).toBeInstanceOf(InvalidTransitionError);
      expect((err as InvalidTransitionError).state).toBe('paid');
      expect((err as InvalidTransitionError).eventType).toBe('cancel');
    }
  });
  it('rejects unknown/prototype strings; canTransition never throws', () => {
    for (const bad of ['constructor', '__proto__', 'toString', 'hasOwnProperty', '', 'PAY']) {
      expect(canTransition('pending', bad as any)).toBe(false);
      expect(canTransition(bad as any, 'pay')).toBe(false);
      expect(() => transition('pending', { type: bad } as any)).toThrow(InvalidTransitionError);
      expect(() => transition(bad as any, { type: 'pay' })).toThrow(InvalidTransitionError);
    }
    expect(canTransition(undefined as any, null as any)).toBe(false);
  });
});

describe('replay', () => {
  it('defaults to pending with initial history', () => {
    expect(replay([])).toEqual({ state: 'pending', history: ['pending'] });
  });
  it('applies events in order', () => {
    expect(replay([{ type: 'pay' }, { type: 'ship' }, { type: 'deliver' }])).toEqual({
      state: 'delivered', history: ['pending', 'paid', 'shipped', 'delivered'],
    });
  });
  it('supports initial state', () => {
    expect(replay([{ type: 'refund' }], 'delivered').state).toBe('refunded');
  });
  it('throws on first invalid event', () => {
    expect(() => replay([{ type: 'pay' }, { type: 'cancel' }, { type: 'bogus' } as any])).toThrow(
      expect.objectContaining({ state: 'paid', eventType: 'cancel' }));
  });
  it('throws for invalid initial state', () => {
    expect(() => replay([{ type: 'pay' }], 'nope' as any)).toThrow(InvalidTransitionError);
  });
  it('does not mutate input', () => {
    const evs = Object.freeze([Object.freeze({ type: 'pay' as const })]);
    replay(evs);
    expect(evs).toEqual([{ type: 'pay' }]);
  });
});
